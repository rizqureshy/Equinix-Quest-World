import * as THREE from 'three';
import type { EventBus, WorldEvents } from '../../core/EventBus';
import type { InteractionSystem, Interactable } from '../../core/Interaction';
import { steer, type Vec2 } from '../../core/navigation';
import type { PlayerController } from '../../core/PlayerController';
import type { QuestRuntime } from '../../core/QuestRuntime';
import type { ProgramHost } from '../../programs/Program';
import { CITY_NODES, type CityNode, type CityProgram } from '../../programs/city/CityProgram';
import type { Canvas } from '../../world/Canvas';
import { Guides } from '../../world/Guides';

/** How close the player must be to a post to use it. */
const REACH = 2.3;

/** The opening: hello, a demonstration, an invitation. After that the player leads. */
const enum Beat {
  Hello,
  Demo,
  Free,
}

export interface QuestAction {
  id: string;
  label: string;
  run(): void;
}

const isNode = (id: string): id is CityNode => (CITY_NODES as readonly string[]).includes(id);

/**
 * The behaviour of Quest 000. The manifest says what may happen in each state; this module
 * makes it happen in the world: the opening beats in the empty Canvas, what follows when a
 * program arrives or leaves, and the carrying of threads between the city's posts.
 */
export class GenesisQuest {
  /** 1 while a thread is in the player's hand. For sound. */
  carrying = 0;
  /** 0..1, how close the carried thread is to a post it could land on. For sound. */
  nearness = 0;
  readonly guides = new Guides();

  private beat: Beat = Beat.Hello;
  private beatTime = 0;
  private cued = false;
  private demoAsked = false;
  /** True while the Colonnade is arriving as Quinn's own demonstration. */
  private demoRunning = false;
  private said = new Set<string>();
  private highlighted: string | null = null;
  private pathTarget: string | null = null;
  private resetting = false;
  private nodeItems = new Map<CityNode, Interactable>();

  constructor(
    private bus: EventBus<WorldEvents>,
    private quest: QuestRuntime,
    private world: Canvas,
    private host: ProgramHost,
    private city: CityProgram,
    private player: PlayerController,
    interactions: InteractionSystem,
    private companionBusy: () => boolean,
    private voiceReady: () => boolean = () => true,
    /** Lets the companion know whether it may nudge. */
    private setNudges: (on: boolean) => void = () => {},
    /** Asks the gateway to load a program, as Quinn. */
    private quinnLoads: (programId: string) => boolean = () => false,
  ) {
    world.scene.add(this.guides.group);
    world.hideFromReflection(this.guides.group);

    for (const node of CITY_NODES) {
      const item: Interactable = {
        id: node,
        x: 0,
        z: 0,
        y: 1.15,
        range: REACH,
        prompt: () => this.promptFor(node),
        onInteract: () => void this.use(node),
      };
      this.nodeItems.set(node, item);
      interactions.add(item);
    }

    bus.on('program', (e) => this.onProgram(e.id, e.phase));
    bus.on('quest:state', () => this.clearPointers());
    bus.on('request', () => {
      // The player has taken the lead: no need for the demonstration.
      if (this.beat !== Beat.Free) this.setBeat(Beat.Free);
    });
  }

  // --- The opening -------------------------------------------------------------

  private setBeat(beat: Beat): void {
    this.beat = beat;
    this.beatTime = 0;
    this.cued = false;
    this.setNudges(beat === Beat.Free);
  }

  private updateBeats(dt: number): void {
    if (this.beat === Beat.Free) return;
    this.beatTime += dt;
    if (this.beat === Beat.Hello) {
      if (!this.cued && this.beatTime > 1.2 && this.voiceReady()) {
        this.cued = true;
        this.bus.emit('companion:cue', { key: 'hello' });
      }
      const responded = this.player.looked > 0.9 || this.player.walked > 1.5 || this.beatTime > 20;
      if (this.cued && this.beatTime > 3 && !this.companionBusy() && responded) this.setBeat(Beat.Demo);
    } else if (this.beat === Beat.Demo) {
      if (!this.cued) {
        this.cued = true;
        this.bus.emit('companion:cue', { key: 'demo' });
      } else if (!this.demoAsked && this.beatTime > 1.3) {
        // Quinn loads something unasked, once, to show that things can be loaded at all.
        this.demoAsked = true;
        this.demoRunning = this.quinnLoads('colonnade');
        if (!this.demoRunning) this.setBeat(Beat.Free);
      }
    }
  }

  /** Skips the opening, as if the player had already been shown around. */
  skipOpening(): void {
    if (this.beat !== Beat.Free) this.setBeat(Beat.Free);
  }

  // --- Programs arriving and leaving ----------------------------------------------

  private onProgram(id: string, phase: WorldEvents['program']['phase']): void {
    if (this.resetting) return;
    const program = this.host.loaded;
    if (phase === 'loading' && program) {
      const origin = program.reveal.origin.value;
      this.world.pulse({ x: origin.x, z: origin.z }, program.reach + 6, program.reach / 3.6);
      this.bus.emit('moment', { id: 'materialize', at: { x: origin.x, y: 1, z: origin.z } });
      if (id === 'city') this.placeNodes();
    } else if (phase === 'ready') {
      if (id === 'city') {
        this.quest.dispatch('simulation-loaded');
        this.bus.emit('companion:cue', { key: 'city-ready', delay: 0.4 });
      } else if (this.demoRunning) {
        this.demoRunning = false;
        this.bus.emit('companion:cue', { key: 'demo-done', delay: 0.3 });
        // The first Quest is offered once, after a pause. Any request from the player cancels it.
        this.bus.emit('companion:cue', { key: 'invite-001', delay: 9 });
        this.setBeat(Beat.Free);
      } else {
        this.bus.emit('companion:cue', { key: `${id}-ready`, delay: 0.3 });
      }
    } else if (phase === 'unloading') {
      this.demoRunning = false;
      const origin = program?.reveal.origin.value;
      if (origin) this.bus.emit('moment', { id: 'dematerialize', at: { x: origin.x, y: 1, z: origin.z } });
      if (id === 'city') {
        this.carrying = 0;
        this.quest.dispatch('simulation-unloaded');
      }
    } else if (phase === 'gone') {
      if (!this.host.swapping) this.bus.emit('companion:cue', { key: 'cleared', delay: 0.2 });
    }
  }

  private placeNodes(): void {
    for (const node of CITY_NODES) {
      const post = this.city.post(node);
      const item = this.nodeItems.get(node)!;
      item.x = post.x;
      item.z = post.z;
    }
  }

  private get cityReady(): boolean {
    return this.host.readyId === 'city';
  }

  // --- Threads -------------------------------------------------------------------

  private promptFor(node: CityNode): string | null {
    if (!this.cityReady) return null;
    const from = this.city.carryingFrom;
    if (!from) return this.quest.allows('take-thread') ? 'Take a thread' : null;
    if (from === node) return 'Put the thread back';
    return this.city.graph.has(from, node) ? 'Take this connection away' : 'Connect the thread';
  }

  private near(node: CityNode): boolean {
    const post = this.city.post(node);
    return Math.hypot(post.x - this.player.position.x, post.z - this.player.position.z) <= REACH + 0.2;
  }

  private at(v: THREE.Vector3): { x: number; y: number; z: number } {
    return { x: v.x, y: v.y, z: v.z };
  }

  private sayOnce(key: string, delay = 0.5): boolean {
    if (this.said.has(key)) return false;
    this.said.add(key);
    this.bus.emit('companion:cue', { key, delay, interrupt: true });
    return true;
  }

  /**
   * Uses a post: takes its thread, lands the carried thread on it, or puts the thread back.
   * Refused unless the player is standing at it.
   */
  use(node: CityNode): boolean {
    if (!this.cityReady || !this.near(node)) return false;
    const city = this.city;
    const from = city.carryingFrom;

    if (!from) {
      if (!this.quest.dispatch('take-thread')) return false;
      city.take(node);
      this.carrying = 1;
      this.bus.emit('moment', { id: 'take', at: this.at(city.top(node)) });
      this.sayOnce('took', 0.9);
      return true;
    }

    if (from === node) {
      city.drop();
      this.carrying = 0;
      this.bus.emit('moment', { id: 'drop', at: this.at(city.top(node)) });
      this.settle();
      this.sayOnce('dropped');
      return true;
    }

    const indirectBefore = city.graph.indirectPairs();
    const wasWhole = city.graph.allConnected;
    const result = city.connect(node);
    if (result === 'refused') return false;
    this.carrying = 0;
    const middle = city.top(from).clone().lerp(city.top(node), 0.5);
    if (result === 'added') {
      this.bus.emit('moment', { id: 'link', at: this.at(middle) });
      if (city.graph.allConnected && !wasWhole) {
        this.quest.dispatch('all-connected');
        const centre = city.centre;
        this.world.pulse({ x: centre.x, z: centre.z }, 30, 7);
        this.bus.emit('moment', { id: 'whole', at: { x: centre.x, y: 1.5, z: centre.z } });
        this.bus.emit('companion:cue', { key: 'connected', delay: 2.2, interrupt: true });
        if (!this.said.has('reflect')) {
          this.said.add('reflect');
          this.bus.emit('companion:cue', { key: 'reflect', delay: 5.5 });
        }
      } else {
        this.settle();
        if (!this.sayOnce('first-link', 0.8) && city.graph.indirectPairs() > indirectBefore) this.sayOnce('through', 1.2);
      }
    } else {
      this.bus.emit('moment', { id: 'unlink', at: this.at(middle) });
      this.settle();
      this.sayOnce('unlinked', 0.8);
    }
    return true;
  }

  /** After a thread lands or is put back: the quest rests wherever the city now stands. */
  private settle(): void {
    this.quest.dispatch(this.city.graph.allConnected ? 'all-connected' : 'settle');
  }

  /** Takes every thread away. False when there is nothing to take. */
  clearThreads(): boolean {
    if (!this.cityReady) return false;
    if (this.city.graph.size === 0 && !this.city.carryingFrom) return false;
    this.city.clearThreads();
    this.carrying = 0;
    this.quest.dispatch('threads-cleared');
    this.bus.emit('moment', { id: 'unlink', at: this.at(this.city.centre) });
    return true;
  }

  /** For the action list and tests: does what the interaction does, if the player is in reach. */
  perform(interaction: string, node: string): boolean {
    if (!isNode(node)) return false;
    const from = this.city.carryingFrom;
    if (interaction === 'take-thread') return !from && this.use(node);
    if (interaction === 'drop-thread') return from === node && this.use(node);
    if (interaction === 'connect-thread') return !!from && from !== node && this.use(node);
    return false;
  }

  // --- Pointing and guiding -------------------------------------------------------

  /** The place Quinn means by "the nearest place still out of reach". */
  private nextNode(): CityNode | null {
    if (!this.cityReady) return null;
    const distance = (n: string): number => {
      const post = this.city.post(n as CityNode);
      return Math.hypot(post.x - this.player.position.x, post.z - this.player.position.z);
    };
    const from = this.city.carryingFrom;
    const found = this.city.graph.nearestUnreached(from, distance);
    if (found) return found as CityNode;
    // Everything is reachable, or nothing is carried and all are alive: any other post will do.
    let best: CityNode | null = null;
    for (const n of CITY_NODES) if (n !== from && (!best || distance(n) < distance(best))) best = n;
    return best;
  }

  private resolve(id: string): CityNode | null {
    if (id === 'next') return this.nextNode();
    return isNode(id) && this.cityReady ? id : null;
  }

  /** Where an entity is, in the world, or null if it is not there. */
  entity(id: string): { x: number; y: number; z: number } | null {
    const node = this.resolve(id);
    return node ? this.at(this.city.top(node)) : null;
  }

  highlight(id: string): void {
    const node = this.resolve(id);
    if (!node) return;
    this.highlighted = node;
    this.guides.setBeacon(this.city.top(node));
  }

  showPath(id: string): void {
    const node = this.resolve(id);
    if (!node) return;
    this.highlight(node);
    this.pathTarget = node;
    this.guides.showPath(this.route(this.city.post(node)));
  }

  /** A walkable line of points from the player to a target, bending around what is in the way. */
  private route(to: THREE.Vector3): Vec2[] {
    const points: Vec2[] = [];
    const target = { x: to.x, z: to.z };
    let at = { x: this.player.position.x, z: this.player.position.z };
    for (let i = 0; i < 48; i++) {
      const left = Math.hypot(target.x - at.x, target.z - at.z);
      if (left < 1.1) break;
      const dir = steer(at, target, this.host.obstacles, 0.9);
      at = { x: at.x + dir.x * 0.6, z: at.z + dir.z * 0.6 };
      if (i > 0) points.push(at);
    }
    return points;
  }

  get highlightedId(): string | null {
    return this.highlighted;
  }

  private clearPointers(): void {
    this.highlighted = null;
    this.pathTarget = null;
    this.guides.setBeacon(null);
    this.guides.clearPath();
  }

  guideTo(id: string, then?: () => void): void {
    const node = this.resolve(id);
    if (!node) return;
    const post = this.city.post(node);
    this.player.guideTo({ x: post.x, z: post.z }, { standOff: 1.25, lookAtY: 1.15, onArrive: then });
  }

  /** "Walk me to the next place of interest." */
  guideToPrimary(): void {
    if (this.cityReady) this.guideTo('next');
  }

  pick(origin: THREE.Vector3, direction: THREE.Vector3): string | null {
    return this.cityReady ? this.city.pick(origin, direction) : null;
  }

  /** Everything that can be done right now, as plain actions: the route that needs no spatial skill. */
  actions(): QuestAction[] {
    const list: QuestAction[] = [];
    const ask = (text: string): void => this.bus.emit('request', { text, via: 'chosen' });
    if (this.cityReady) {
      const from = this.city.carryingFrom;
      const label = (n: CityNode): string => this.quest.manifest.entities[n].label;
      for (const node of CITY_NODES) {
        if (!from) {
          list.push({ id: `take:${node}`, label: `Take a thread from ${label(node)}`, run: () => this.guideTo(node, () => this.perform('take-thread', node)) });
        } else if (node === from) {
          list.push({ id: `drop:${node}`, label: 'Put the thread back', run: () => this.guideTo(node, () => this.perform('drop-thread', node)) });
        } else {
          const verb = this.city.graph.has(from, node) ? 'Take away the connection to' : 'Carry the thread to';
          list.push({ id: `connect:${node}`, label: `${verb} ${label(node)}`, run: () => this.guideTo(node, () => this.perform('connect-thread', node)) });
        }
      }
      if (this.city.graph.size > 0) list.push({ id: 'ask:reset', label: 'Ask Quinn to clear the threads', run: () => ask('Clear the threads') });
    }
    if (!this.host.busy) {
      const loaded = this.host.loaded?.id ?? null;
      for (const program of this.host.list()) {
        if (program.id !== loaded) {
          list.push({ id: `ask:load:${program.id}`, label: `Ask Quinn to load ${program.title.replace(/^The /, 'the ')}`, run: () => ask(`Load ${program.title}`) });
        }
      }
      if (loaded) list.push({ id: 'ask:unload', label: 'Ask Quinn to clear it all away', run: () => ask('Clear it away') });
    }
    return list;
  }

  /** What the player might ask for next, offered beside the request line. */
  suggestions(): string[] {
    if (this.host.busy) return [];
    const loaded = this.host.loaded?.id ?? null;
    const list: string[] = [];
    if (loaded !== 'invisible-city') list.push('Load the Invisible City');
    if (loaded !== 'city') list.push('Load the interconnection simulation');
    if (loaded !== 'colonnade') list.push('Show me the colonnade');
    if (loaded === 'city' && this.city.graph.size > 0) list.push('Clear the threads');
    if (loaded) list.push('Clear it away');
    else list.push('What can you load?');
    return list;
  }

  reset(): void {
    this.resetting = true;
    this.host.reset();
    this.city.resetState();
    this.resetting = false;
    this.carrying = 0;
    this.nearness = 0;
    this.said.clear();
    this.demoAsked = false;
    this.demoRunning = false;
    this.clearPointers();
    this.setBeat(Beat.Hello);
  }

  update(dt: number, time: number, reducedMotion: boolean): void {
    if (this.quest.state === 'canvas') this.updateBeats(dt);

    // How close the carried thread is to somewhere it could land.
    let nearness = 0;
    const from = this.cityReady ? this.city.carryingFrom : null;
    if (from) {
      for (const node of CITY_NODES) {
        if (node === from) continue;
        const post = this.city.post(node);
        const d = Math.hypot(post.x - this.player.position.x, post.z - this.player.position.z);
        nearness = Math.max(nearness, 1 - Math.min(1, Math.max(0, d - 1.2) / 7));
      }
    }
    this.nearness = nearness;

    // A path has done its job once the player is nearly there.
    if (this.pathTarget && isNode(this.pathTarget) && this.near(this.pathTarget)) {
      this.pathTarget = null;
      this.guides.clearPath();
    }
    this.guides.update(time, reducedMotion);
  }
}
