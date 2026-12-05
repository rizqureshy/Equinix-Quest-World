import { SELLER } from '../../brand';
import * as THREE from 'three';
import type { EventBus, WorldEvents } from '../../core/EventBus';
import type { InteractionSystem, Interactable } from '../../core/Interaction';
import { steer, type Vec2 } from '../../core/navigation';
import type { PlayerController } from '../../core/PlayerController';
import type { QuestRuntime } from '../../core/QuestRuntime';
import type { ProgramHost } from '../../programs/Program';
import type { MeridianProgram } from '../../programs/meridian/MeridianProgram';
import type { Canvas } from '../../world/Canvas';
import { Guides } from '../../world/Guides';
import type { QuestAction } from '../000-genesis/GenesisQuest';
import { invisibleCityManifest } from './manifest';
import {
  CAPACITY,
  DISCOVERY_PROMPTS,
  ENTITIES,
  ENTITY_IDS,
  InvisibleCityModel,
  REACH_WORDS,
  STORY_ELEMENTS,
  describe,
  isEntity,
  isParticipant,
  storyElements,
  type CardContent,
  type ConnectRefusal,
  type EntityId,
  type Reach,
  type RouteMode,
  type StoryElement,
} from './scenario';

const REACH = 2.3;
const POST_TOP = 1.15;

/** One thing an inspect card offers to do. Nothing consequential happens without one of these being chosen. */
export interface CardChoice {
  id: string;
  label: string;
  run(): void;
}

export interface CardView extends CardContent {
  /** Where the card belongs in the world. */
  at: THREE.Vector3;
  note: string | null;
  primary: CardChoice | null;
  secondary: CardChoice | null;
}

export interface LabelSpec {
  id: string;
  at: THREE.Vector3;
  title: string;
  sub: string | null;
  /** The shape that goes with this kind of reach, so that it never rests on colour. */
  reach: Reach | 'linked' | null;
  alpha: number;
}

export interface QuestStatusView {
  /** Where the story has got to, in a few words. */
  chapter?: string | null;
  role: string;
  /** Connection capacity, once it matters. */
  capacity: { left: number; total: number } | null;
  lens: boolean;
}

/** A visit part-way through, as kept in the browser so that a reload does not lose it. */
export interface Checkpoint {
  state: string;
  model: unknown;
  said: string[];
  arrivals: number;
  segmentSeen: boolean;
  sellerOffered: boolean;
}

export interface StoryCheck {
  /** The elements currently marked, by the words heard or by the player's own judgement. */
  marked: Set<StoryElement>;
}

/** What a participant makes possible once connected. Always conditional, never a promise. */
const CAPABILITY: Record<string, string> = {
  payments: 'A private route for payments',
  cloud: 'Private access to cloud workloads',
  ai: 'A private way to explore AI services',
};

/**
 * The behaviour of Quest 001. The manifest says what may happen in each state and the model
 * enforces the rules of the scenario; this module turns what the player does into calls on
 * both, and tells the program what to draw. It holds no rules of its own.
 */
export class InvisibleCityQuest {
  readonly model = new InvisibleCityModel();
  readonly guides = new Guides();
  /** True from the moment the city starts to arrive until it starts to leave. */
  active = false;
  storyCheck: StoryCheck | null = null;

  private cardId: EntityId | null = null;
  private cardOpenedAt: Vec2 | null = null;
  private said = new Set<string>();
  private highlighted: string | null = null;
  private pathTarget: EntityId | null = null;
  private arrivals = 0;
  private segmentSeen = false;
  private sellerOffered = false;
  private awakenTime = 0;
  /** True while Quinn has gone to stand by something, to point at it. */
  private stationed = false;
  private items = new Map<EntityId, Interactable>();
  private labelPoints = new Map<EntityId, THREE.Vector3>();
  /**
   * The guided demo: the story takes the steps a player would walk to, and the player only
   * looks, chooses and confirms. Nothing consequential is ever done for them.
   */
  guided = false;
  private guideTaken = new Set<string>();
  private guideStep: string | null = null;
  private guideClock = 0;

  constructor(
    private bus: EventBus<WorldEvents>,
    private quest: QuestRuntime,
    private world: Canvas,
    private host: ProgramHost,
    private city: MeridianProgram,
    private player: PlayerController,
    interactions: InteractionSystem,
    /** Lets the companion know whether it may nudge. */
    private setNudges: (on: boolean) => void = () => {},
    /** Opens the place where the player answers Quinn in words. */
    private openAsk: () => void = () => {},
    /** Announces one of the manifest's story beats, after a delay in seconds. */
    private announce: (key: string, delay: number) => void = () => {},
  ) {
    world.scene.add(this.guides.group);
    world.hideFromReflection(this.guides.group);

    for (const id of ENTITY_IDS) {
      const item: Interactable = {
        id,
        x: 0,
        z: 0,
        y: POST_TOP,
        range: REACH,
        prompt: () => this.promptFor(id),
        onInteract: () => this.use(id),
      };
      this.items.set(id, item);
      interactions.add(item);
    }

    bus.on('program', (e) => {
      if (e.id === this.city.id) this.onProgram(e.phase);
    });
    bus.on('quest:state', () => this.clearPointers());
  }

  // --- Arriving and leaving -------------------------------------------------------

  private onProgram(phase: WorldEvents['program']['phase']): void {
    if (phase === 'loading') {
      this.clearState();
      this.active = true;
      this.quest.enter(invisibleCityManifest);
      for (const id of ENTITY_IDS) {
        const post = this.city.post(id);
        const item = this.items.get(id)!;
        item.x = post.x;
        item.z = post.z;
        this.labelPoints.set(id, this.city.anchor(id).clone().setY(this.city.anchor(id).y + 0.32));
      }
    } else if (phase === 'ready') {
      this.setNudges(true);
      const back = this.pending;
      this.pending = null;
      if (!back || !this.resume(back)) this.bus.emit('companion:cue', { key: 'ready', delay: 0.4 });
    } else if (phase === 'unloading') {
      this.end();
    }
  }

  // --- Coming back after the page was reloaded ----------------------------------------

  private pending: Checkpoint | null = null;

  /**
   * Where this visit has got to, as plain data: the chapter, what has been looked at and
   * what has been connected. Nothing the player typed or said is in it. Null when there is
   * nothing worth coming back to.
   */
  checkpoint(): Checkpoint | null {
    if (!this.ready || !this.atStake) return null;
    return {
      state: this.quest.state,
      model: this.model.save(),
      said: [...this.said],
      arrivals: this.arrivals,
      segmentSeen: this.segmentSeen,
      sellerOffered: this.sellerOffered,
    };
  }

  /** Asks for a saved visit to be put back as soon as the city has next finished arriving. */
  resumeWhenReady(saved: unknown): boolean {
    if (typeof saved !== 'object' || saved === null) return false;
    const c = saved as Partial<Checkpoint>;
    if (typeof c.state !== 'string' || !Object.hasOwn(invisibleCityManifest.states, c.state)) return false;
    this.pending = c as Checkpoint;
    return true;
  }

  /** Puts a saved visit back. Everything in it is checked: it has been outside the program. */
  private resume(saved: Checkpoint): boolean {
    if (!this.model.restore(saved.model)) return false;
    if (!this.quest.restore(saved.state)) {
      this.model.reset();
      return false;
    }
    this.said = new Set(Array.isArray(saved.said) ? saved.said.filter((k): k is string => typeof k === 'string').slice(0, 200) : []);
    this.arrivals = typeof saved.arrivals === 'number' && saved.arrivals > 0 ? Math.min(999, Math.floor(saved.arrivals)) : 0;
    this.segmentSeen = saved.segmentSeen === true;
    this.sellerOffered = saved.sellerOffered === true;
    // The picture follows the model, exactly as it does when the player makes the changes.
    this.city.view.lens = this.model.lensEnabled;
    this.syncView();
    if (this.model.role === 'seller') {
      this.city.view.wider = true;
      this.host.obstacles.push(...this.city.widerObstacles);
    }
    if (this.quest.state === 'hint') this.pointAtNextDoor(1.6);
    // Quinn says where things stand by giving the next step, as for anyone who asks.
    else this.bus.emit('companion:call', { unprompted: true });
    this.changed();
    return true;
  }

  /** Quinn goes and stands over the building next door. Nothing about it has changed yet. */
  private pointAtNextDoor(delay: number): void {
    this.highlight('payments');
    const over = this.city.anchor('payments');
    this.stationed = true;
    this.bus.emit('companion:cue', { key: 'hidden', delay, interrupt: false, station: { x: over.x, y: over.y + 0.9, z: over.z } });
  }

  /** The city is going: nothing of this visit to it is kept. */
  private end(): void {
    if (!this.active) return;
    this.active = false;
    this.clearState();
    this.quest.leave();
  }

  private clearState(): void {
    this.model.reset();
    this.city.resetState();
    this.removeWiderObstacles();
    this.cardId = null;
    this.cardOpenedAt = null;
    this.storyCheck = null;
    this.said.clear();
    this.arrivals = 0;
    this.segmentSeen = false;
    this.sellerOffered = false;
    this.awakenTime = 0;
    this.guideTaken.clear();
    this.guideStep = null;
    this.releaseQuinn();
    this.clearPointers();
  }

  private removeWiderObstacles(): void {
    for (const o of this.city.widerObstacles) {
      const i = this.host.obstacles.indexOf(o);
      if (i >= 0) this.host.obstacles.splice(i, 1);
    }
  }

  private get ready(): boolean {
    return this.active && this.host.readyId === this.city.id;
  }

  private changed(): void {
    this.bus.emit('quest:changed', {});
  }

  private cue(key: string, delay = 0.5, interrupt = true): void {
    this.bus.emit('companion:cue', { key, delay, interrupt });
  }

  /** A realization is the player's own, so each is announced once in a visit. */
  private beatOnce(key: string, delay: number): void {
    if (this.said.has(`beat:${key}`)) return;
    this.said.add(`beat:${key}`);
    this.announce(key, delay);
  }

  /** Lets Quinn go back to the player's side. */
  private releaseQuinn(): void {
    if (!this.stationed) return;
    this.stationed = false;
    this.bus.emit('companion:cue', { key: '', station: null });
  }

  private sayOnce(key: string, delay = 0.5, interrupt = true): boolean {
    if (this.said.has(key)) return false;
    this.said.add(key);
    this.cue(key, delay, interrupt);
    return true;
  }

  private at(v: THREE.Vector3): { x: number; y: number; z: number } {
    return { x: v.x, y: v.y, z: v.z };
  }

  /** What an entity is called right now: its real name only once something has identified it. */
  private nameOf(id: EntityId): string {
    const def = ENTITIES[id];
    if (id === 'meridian' || this.model.lensEnabled || this.model.isLinked(id)) return def.name;
    if ((id === 'transit_a' || id === 'transit_b') && this.model.paymentsSent > 0) return def.name;
    return def.plainName;
  }

  // --- Looking at things ------------------------------------------------------------

  /** How an entity is referred to in a sentence, by what is known about it so far. */
  private spoken(id: EntityId): string {
    if (id === 'meridian') return ENTITIES.meridian.name;
    if (this.nameOf(id) === ENTITIES[id].name) return invisibleCityManifest.entities[id].label;
    const plain = ENTITIES[id].plainName;
    return plain.charAt(0).toLowerCase() + plain.slice(1);
  }

  private promptFor(id: EntityId): string | null {
    if (!this.ready) return null;
    if (this.cardId === id) return this.card?.primary?.label ?? 'Close';
    return `Look at ${this.spoken(id)}`;
  }

  /** E at a post: look at the thing; E again: do what its card offers, or put the card away. */
  private use(id: EntityId): void {
    if (this.cardId !== id) {
      this.inspect(id);
      return;
    }
    const primary = this.card?.primary;
    if (primary) primary.run();
    else this.closeCard();
  }

  /** Opens an entity's card. Works from anywhere: looking is never refused. */
  inspect(id: unknown): boolean {
    if (!this.ready || !isEntity(id) || !this.quest.allows('inspect')) return false;
    this.model.inspect(id);
    this.cardId = id;
    this.cardOpenedAt = { x: this.player.position.x, z: this.player.position.z };
    this.bus.emit('moment', { id: 'focus', at: this.at(this.city.anchor(id)) });

    const lens = this.model.lensEnabled;
    if (id === 'meridian' && this.quest.state === 'loaded') this.sayOnce('inspected-meridian', 0.6, false);
    if ((id === 'transit_a' || id === 'transit_b') && this.arrivals > 0) {
      this.segmentSeen = true;
      this.sayOnce('segment', 0.6);
    }
    // The first realization: the partner Meridian depends on most was next door all along.
    if (lens && id === 'payments' && this.sayOnce('close', 0.5)) this.beatOnce('so-close', 4.6);
    if (lens && id === 'recovery') this.sayOnce('unverified', 0.5);
    if (this.quest.state === 'awaken' && !this.sellerOffered) {
      this.sellerOffered = true;
      this.sayOnce('offer-seller', 4, false);
    }
    this.progress();
    this.changed();
    return true;
  }

  closeCard(): boolean {
    if (!this.cardId) return false;
    this.cardId = null;
    this.cardOpenedAt = null;
    this.changed();
    return true;
  }

  /** The open inspect card, built fresh from the model so it always tells the truth. */
  get card(): CardView | null {
    const id = this.cardId;
    if (!id || !this.ready) return null;
    const content = describe(id, this.model);
    let note: string | null = null;
    let primary: CardChoice | null = null;
    let secondary: CardChoice | null = null;

    if (id === 'meridian') {
      if (this.quest.allows('send-payment')) {
        primary = { id: 'send', label: this.model.paymentsSent ? 'Send a payment request again' : 'Send a payment request', run: () => void this.sendPayment() };
        if (this.model.routeMode === 'alternative') secondary = { id: 'send-old', label: 'Send it the old way, to compare', run: () => void this.sendPayment('existing') };
      }
    } else if (isParticipant(id) && this.quest.allows('connect')) {
      if (this.model.isLinked(id)) {
        primary = { id: 'remove', label: 'Remove this link', run: () => void this.remove(id) };
        note = 'Removing it returns the capacity. Nothing is lost by trying.';
      } else {
        const refusal = this.model.canConnect(id);
        const left = this.model.creditsRemaining;
        if (refusal === null) {
          primary = { id: 'connect', label: `Connect Meridian to ${invisibleCityManifest.entities[id].label}`, run: () => void this.connect(id) };
          note = `Uses 1 of the ${left} connection${left === 1 ? '' : 's'} Meridian can make. Simulated: nothing is provisioned.`;
        } else if (refusal === 'no_capacity') {
          note = 'Both of Meridian’s connections are in use. Remove one to try this instead.';
        } else if (refusal === 'lens_off') {
          note = 'Turn on the Lens to see what could be connected.';
        }
      }
    }
    return { ...content, at: this.labelPoints.get(id)!, note, primary, secondary };
  }

  // --- The payment request ------------------------------------------------------------

  /** Sends a synthetic payment request from Meridian, by the current route or a named one. */
  sendPayment(mode?: RouteMode): boolean {
    if (!this.ready || !this.quest.allows('send-payment')) return false;
    // The CTO looks at their own business before acting on it.
    if (!this.model.hasInspected('meridian')) return false;
    const chosen = mode ?? this.model.routeMode;
    const route = this.model.send(chosen);
    if (!route) return false;
    this.closeCard();
    this.bus.emit('moment', { id: 'take', at: this.at(this.city.anchor('meridian')) });
    this.city.send(route, (stop, last) => {
      this.bus.emit('moment', { id: last ? 'drop' : 'focus', at: this.at(this.city.anchor(stop)) });
      if (last) this.arrived(chosen);
    });
    if (this.quest.dispatch('payment-sent')) this.cue('follow', 0.5);
    this.changed();
    return true;
  }

  private arrived(mode: RouteMode): void {
    this.arrivals += 1;
    const links = this.model.activeLinks.length;
    if (this.quest.state === 'connect' && links > 0) {
      // The player has made a choice and now sees what it did, and did not, change.
      const direct = mode === 'alternative';
      this.said.add(direct ? 'sent-direct' : 'sent-same');
      this.cue(direct ? 'sent-direct' : 'sent-same', 0.4);
      // The second realization comes before the chapter turns, so the cards arrive in order.
      if (direct) this.beatOnce('why-not', 3.4);
      this.quest.dispatch('consequence-seen');
      const centre = this.city.centre;
      this.world.pulse({ x: centre.x, z: centre.z }, 26, 6);
      this.bus.emit('moment', { id: 'whole', at: { x: centre.x, y: 1.5, z: centre.z } });
      // Quinn waits for the cards to be read before describing what has changed.
      this.cue('awaken', direct ? 10.5 : 5.5, false);
      this.beatOnce('what-else', direct ? 6 : 10);
    } else if (mode === 'alternative') {
      if (this.sayOnce('sent-direct', 0.4)) this.beatOnce('why-not', 3.4);
    } else if (this.model.routeMode === 'alternative') {
      this.sayOnce('sent-old', 0.4);
    } else if (links > 0 && this.quest.allows('connect')) {
      this.sayOnce('sent-same', 0.4);
    }
    this.progress();
    this.changed();
  }

  /** Moves the story on when the player has seen what the current scene is for. */
  private progress(): void {
    const state = this.quest.state;
    if (state === 'follow_data' && this.arrivals > 0 && this.segmentSeen) {
      this.quest.dispatch('route-understood');
      this.pointAtNextDoor(2.6);
    } else if (state === 'lens') {
      const others = (['cloud', 'ai', 'recovery'] as const).some((p) => this.model.hasInspected(p, true));
      if (this.model.hasInspected('payments', true) && others) {
        this.quest.dispatch('discovered');
        this.cue('choose', 3.2, false);
      }
    }
  }

  // --- The Lens -------------------------------------------------------------------------

  setLens(enabled: boolean): boolean {
    if (!this.ready || !this.quest.allows('toggle-lens')) return false;
    if (this.model.lensEnabled === enabled) return true;
    this.model.setLens(enabled);
    this.city.view.lens = enabled;
    const centre = this.city.centre;
    this.bus.emit('moment', { id: enabled ? 'path' : 'unlink', at: { x: centre.x, y: 1.5, z: centre.z } });
    this.releaseQuinn();
    if (enabled) {
      this.world.pulse({ x: centre.x, z: centre.z }, 22, 9);
      if (this.quest.dispatch('lens-on')) this.cue('lens-on', 0.8);
    } else {
      this.sayOnce('lens-off', 0.4, false);
    }
    this.changed();
    return true;
  }

  toggleLens(): boolean {
    return this.setLens(!this.model.lensEnabled);
  }

  // --- Connections --------------------------------------------------------------------------

  private syncView(): void {
    const view = this.city.view;
    view.links.clear();
    view.lit.clear();
    for (const p of this.model.activeLinks) {
      view.links.add(p);
      view.lit.add(p);
    }
    // Meridian comes alive with its first connection, and no building lights for any other reason.
    if (this.model.activeLinks.length) view.lit.add('meridian');
  }

  /** Makes a simulated link, if the model allows it. Called only from the player's own confirmation. */
  connect(id: unknown): ConnectRefusal | 'not_now' | null {
    if (!this.ready || !this.quest.allows('connect')) return 'not_now';
    const refusal = this.model.connect(id);
    if (refusal) {
      if (refusal === 'no_capacity') this.cue('no-capacity', 0.3);
      else if (refusal === 'needs_verification') this.cue('unverified', 0.3);
      return refusal;
    }
    const entity = id as EntityId;
    this.syncView();
    const middle = this.city.anchor('meridian').clone().lerp(this.city.anchor(entity), 0.5);
    this.bus.emit('moment', { id: 'link', at: this.at(middle) });
    this.cue(`linked-${entity}`, 0.9);
    this.changed();
    return null;
  }

  remove(id: unknown): boolean {
    if (!this.ready || !this.quest.allows('remove') || !isEntity(id)) return false;
    if (!this.model.remove(id)) return false;
    this.syncView();
    const middle = this.city.anchor('meridian').clone().lerp(this.city.anchor(id), 0.5);
    this.bus.emit('moment', { id: 'unlink', at: this.at(middle) });
    this.sayOnce('removed', 0.5);
    this.changed();
    return true;
  }

  /** Opens a participant's card so the player can decide. This is as far as Quinn may go. */
  previewConnection(id: unknown): boolean {
    if (!isParticipant(id) || !this.quest.allows('connect')) return false;
    return this.inspect(id);
  }

  // --- Seeing like a seller -------------------------------------------------------------------

  seeLikeSeller(): boolean {
    if (!this.ready || !this.quest.dispatch('seller-shift')) return false;
    this.model.role = 'seller';
    this.closeCard();
    this.city.view.wider = true;
    this.host.obstacles.push(...this.city.widerObstacles);
    const centre = this.city.centre;
    this.world.pulse({ x: centre.x, z: centre.z }, 40, 9);
    this.bus.emit('moment', { id: 'materialize', at: { x: centre.x, y: 1, z: centre.z } });
    this.cue('seller', 1.4);
    this.changed();
    return true;
  }

  /** True while Quinn is waiting to hear how the player would open the conversation. */
  get awaitingReflection(): boolean {
    return this.ready && this.quest.allows('reflect');
  }

  /**
   * The player's customer value story. Only which elements it touches is kept, and only
   * until the city is reset or taken away; the words themselves are not stored anywhere.
   */
  reflect(text: string): boolean {
    if (!this.awaitingReflection) return false;
    if (text.trim().split(/\s+/).length < 4) {
      this.cue('reflect-short', 0.3);
      return true;
    }
    const marked = new Set(storyElements(text));
    this.storyCheck = { marked };
    const missing = (['verify', 'need', 'dependency', 'connection', 'outcome'] as const).find((e) => !marked.has(e));
    this.cue(missing ? `reflect-${missing}` : 'reflect-all', 0.6);
    if (this.quest.dispatch('reflected')) {
      this.cue('ending', 9, false);
      this.beatOnce('ending', 12);
    }
    this.changed();
    return true;
  }

  /** The player's own judgement of their story: marks or unmarks one element. */
  toggleStoryElement(element: StoryElement): void {
    if (!this.storyCheck) return;
    if (this.storyCheck.marked.has(element)) this.storyCheck.marked.delete(element);
    else this.storyCheck.marked.add(element);
    this.changed();
  }

  dismissStoryCheck(): void {
    this.storyCheck = null;
    this.changed();
  }

  // --- The guided demo -----------------------------------------------------------------------------

  /** Turns the guided demo on or off. It takes effect for whatever is told from now on. */
  setGuided(on: boolean): void {
    this.guided = on;
    this.guideTaken.clear();
    this.guideStep = null;
  }

  /** True while something is moving that the player is meant to follow with their eyes. */
  get watching(): boolean {
    if (!this.active) return false;
    const view = this.city.view;
    return this.city.sending || (view.lens && this.city.lensProgress < 1) || (view.wider && this.city.widerProgress < 1);
  }

  /**
   * Looks at a thing from where the player stands. Nobody is walked anywhere: the city reads
   * best from where it arrived, and a view that moves by itself is hard to follow.
   */
  private showTo(id: EntityId): void {
    this.inspect(id);
  }

  /** In the demo a click on a building looks at it straight away. False when not in the demo. */
  clicked(id: string): boolean {
    if (!this.guided || !this.ready || !isEntity(id)) return false;
    if (this.cardId !== id) this.showTo(id);
    return true;
  }

  /** The demo's last step: the player may answer in words, or simply end it here. */
  finishGuided(): boolean {
    if (!this.guided || !this.awaitingReflection) return false;
    if (!this.quest.dispatch('reflected')) return false;
    this.cue('ending', 0.6, false);
    this.beatOnce('ending', 4);
    this.changed();
    return true;
  }

  /** The step the demo would take next for the player, if there is one, and how long it waits first. */
  private nextGuidedStep(): { key: string; after: number; run(): void } | null {
    const m = this.model;
    const state = this.quest.state;
    const once = (key: string, after: number, id: EntityId): { key: string; after: number; run(): void } | null =>
      this.guideTaken.has(key) ? null : { key, after, run: () => this.showTo(id) };
    if (state === 'loaded' && !m.hasInspected('meridian')) return once('meridian', 7, 'meridian');
    if (state === 'follow_data' && this.arrivals > 0 && !this.segmentSeen) return once('segment', 1.6, 'transit_a');
    if (state === 'lens') {
      if (!m.hasInspected('payments', true)) return once('payments', 2.2, 'payments');
      return once('another', 11, 'cloud');
    }
    // After a first connection, back to the tower: the card there offers to send again.
    if (state === 'connect' && m.activeLinks.length > 0) return once('send-again', 4, 'meridian');
    return null;
  }

  private autopilot(dt: number): void {
    const next = this.nextGuidedStep();
    if (!next) {
      this.guideStep = null;
      return;
    }
    if (next.key !== this.guideStep) {
      this.guideStep = next.key;
      this.guideClock = next.after;
    }
    // Nothing is opened for the player while something is moving or the world is changing.
    if (this.watching || this.host.busy) return;
    this.guideClock -= dt;
    if (this.guideClock > 0) return;
    this.guideTaken.add(next.key);
    this.guideStep = null;
    next.run();
  }

  // --- Reset ------------------------------------------------------------------------------------

  /** True while the player has done something here that leaving or restarting would throw away. */
  get atStake(): boolean {
    return this.active && this.quest.state !== 'complete' && (!this.model.pristine || this.quest.state !== 'loaded');
  }

  /** Puts the city back to how it arrived. False when there is nothing to put back. */
  restart(): boolean {
    if (!this.ready) return false;
    if (this.model.pristine && this.quest.state === 'loaded') return false;
    this.clearState();
    this.quest.dispatch('quest-reset');
    this.bus.emit('moment', { id: 'unlink', at: { x: this.city.centre.x, y: 1.5, z: this.city.centre.z } });
    this.changed();
    return true;
  }

  /** Leaving QuestWorld altogether: everything goes at once. */
  reset(): void {
    this.active = false;
    this.pending = null;
    this.clearState();
  }

  // --- Pointing and guiding ------------------------------------------------------------------------

  private resolve(id: string): EntityId | null {
    return this.ready && isEntity(id) ? id : null;
  }

  entity(id: string): { x: number; y: number; z: number } | null {
    const e = this.resolve(id);
    return e ? this.at(this.city.post(e).clone().setY(POST_TOP)) : null;
  }

  highlight(id: string): void {
    const e = this.resolve(id);
    if (!e) return;
    this.highlighted = e;
    this.guides.setBeacon(this.city.anchor(e));
  }

  get highlightedId(): string | null {
    return this.highlighted;
  }

  showPath(id: string): void {
    const e = this.resolve(id);
    if (!e) return;
    this.highlight(e);
    this.pathTarget = e;
    const to = this.city.post(e);
    const points: Vec2[] = [];
    const target = { x: to.x, z: to.z };
    let at = { x: this.player.position.x, z: this.player.position.z };
    for (let i = 0; i < 48; i++) {
      if (Math.hypot(target.x - at.x, target.z - at.z) < 1.1) break;
      const dir = steer(at, target, this.host.obstacles, 0.9);
      at = { x: at.x + dir.x * 0.6, z: at.z + dir.z * 0.6 };
      if (i > 0) points.push(at);
    }
    this.guides.showPath(points);
  }

  private clearPointers(): void {
    this.highlighted = null;
    this.pathTarget = null;
    this.guides.setBeacon(null);
    this.guides.clearPath();
  }

  guideTo(id: string, then?: () => void): void {
    const e = this.resolve(id);
    if (!e) return;
    const post = this.city.post(e);
    this.player.guideTo({ x: post.x, z: post.z }, { standOff: 1.25, lookAtY: POST_TOP, onArrive: then });
  }

  /** "Walk me to the next place of interest." */
  guideToPrimary(): void {
    if (!this.ready) return;
    const m = this.model;
    const state = this.quest.state;
    let target: EntityId = 'meridian';
    if (state === 'follow_data') target = this.arrivals > 0 ? 'transit_a' : 'meridian';
    else if (state === 'hint') target = 'payments';
    else if (state === 'lens') target = m.hasInspected('payments', true) ? 'cloud' : 'payments';
    else if (state === 'connect') target = m.activeLinks.length === 0 ? 'payments' : 'meridian';
    else if (state === 'awaken') target = m.activeLinks[0] ?? 'payments';
    this.guideTo(target);
  }

  pick(origin: THREE.Vector3, direction: THREE.Vector3): string | null {
    return this.ready ? this.city.pick(origin, direction) : null;
  }

  // --- What the interface shows ------------------------------------------------------------------------

  /**
   * What "interact" does when the player is not standing at anything: the open card's
   * action, or whatever Quinn is currently offering.
   */
  offer(): { prompt: string; run(): void } | null {
    if (!this.ready) return null;
    const card = this.card;
    // A card with something to do takes the key. One that only informs is put away with Esc.
    if (card?.primary) return { prompt: card.primary.label, run: card.primary.run };
    const state = this.quest.state;
    if (state === 'hint') return { prompt: 'Turn on the Lens', run: () => void this.setLens(true) };
    if (state === 'awaken' && this.sellerOffered) return { prompt: 'Step back, and see like a seller', run: () => void this.seeLikeSeller() };
    if (state === 'seller') return this.guided ? { prompt: 'Finish the demo', run: () => void this.finishGuided() } : { prompt: 'Answer Quinn', run: () => this.openAsk() };
    if (state === 'complete' && this.guided) return { prompt: 'Play the demo again', run: () => void this.restart() };
    return null;
  }

  /** One line saying how to take the step Quinn has just offered, when it is not obvious. */
  tip(): string | null {
    if (!this.ready) return null;
    const state = this.quest.state;
    if (state === 'hint') return 'Press L to turn on the Lens.';
    if (state === 'seller') return this.guided ? 'Press T to answer in your own words, or finish the demo here.' : 'Press T and tell Quinn how you would open the conversation.';
    if (this.guided && state === 'connect' && this.model.activeLinks.length === 0) return 'Click any building to look at it. Connect the one you would choose.';
    return null;
  }

  status(): QuestStatusView | null {
    if (!this.ready) return null;
    const showCapacity = this.quest.allows('connect') || this.model.activeLinks.length > 0;
    return {
      role: this.model.role === 'seller' ? `You are ${SELLER}` : "You are Meridian Financial's CTO",
      capacity: showCapacity ? { left: this.model.creditsRemaining, total: CAPACITY } : null,
      lens: this.model.lensEnabled,
    };
  }

  labels(): LabelSpec[] {
    if (!this.active || this.host.presence < 0.98) return [];
    const list: LabelSpec[] = [];
    const awake = ['awaken', 'seller', 'complete'].includes(this.quest.state);
    for (const id of ENTITY_IDS) {
      const at = this.labelPoints.get(id)!;
      const def = ENTITIES[id];
      const seen = this.model.lensEnabled ? this.city.lensSeen(id) : 0;
      const linked = this.model.isLinked(id);
      if (seen > 0.02 || linked) {
        const sub = linked && awake ? CAPABILITY[id] : linked ? 'Connected' : REACH_WORDS[def.reach];
        list.push({ id, at, title: def.name, sub: id === 'meridian' ? null : sub, reach: linked ? 'linked' : def.reach, alpha: linked ? 1 : seen });
      } else if (id === 'meridian') {
        list.push({ id, at, title: def.name, sub: null, reach: null, alpha: 1 });
      } else if ((id === 'transit_a' || id === 'transit_b') && this.city.traced >= (id === 'transit_a' ? 1 : 2)) {
        list.push({ id, at, title: 'Network segment', sub: null, reach: null, alpha: 1 });
      }
    }
    return list;
  }

  /** Everything that can be done right now, as plain actions: the route that needs no spatial skill. */
  actions(): QuestAction[] {
    if (!this.ready) return [];
    const list: QuestAction[] = [];
    const ask = (text: string): void => this.bus.emit('request', { text, via: 'chosen' });
    const card = this.card;
    if (card?.primary) list.push({ id: 'card:primary', label: card.primary.label, run: card.primary.run });
    if (card?.secondary) list.push({ id: 'card:secondary', label: card.secondary.label, run: card.secondary.run });
    const state = this.quest.state;
    if (state === 'hint' || this.quest.allows('toggle-lens')) {
      list.push({ id: 'lens', label: this.model.lensEnabled ? 'Turn the Lens off' : 'Turn the Lens on', run: () => void this.toggleLens() });
    }
    if (this.model.hasInspected('meridian') && !(card?.id === 'meridian')) {
      list.push({ id: 'send', label: 'Send a payment request', run: () => void this.sendPayment() });
    }
    if (state === 'awaken' && this.sellerOffered) list.push({ id: 'seller', label: 'Step back, and see like a seller', run: () => void this.seeLikeSeller() });
    if (this.awaitingReflection) list.push({ id: 'answer', label: 'Tell Quinn how you would open the conversation', run: () => this.openAsk() });
    for (const id of ENTITY_IDS) {
      if (card?.id === id) continue;
      list.push({ id: `look:${id}`, label: `Look at ${this.spoken(id)}`, run: () => void this.inspect(id) });
    }
    if (!this.host.busy) {
      if (!this.model.pristine || state !== 'loaded') list.push({ id: 'ask:reset', label: 'Ask Quinn to start it again', run: () => ask('Start it again') });
      list.push({ id: 'ask:unload', label: 'Ask Quinn to clear it all away', run: () => ask('Clear it away') });
    }
    return list;
  }

  /** What the player might ask for next, offered beside the request line. */
  suggestions(): string[] {
    if (!this.ready || this.host.busy) return [];
    const state = this.quest.state;
    if (state === 'seller') return [...DISCOVERY_PROMPTS];
    const list: string[] = [];
    if (state === 'hint') list.push('Turn on the Lens');
    else if (this.quest.allows('toggle-lens')) list.push(this.model.lensEnabled ? 'Turn off the Lens' : 'Turn on the Lens');
    if (this.model.hasInspected('meridian')) list.push('Send a payment');
    if (state === 'awaken') list.push('Show me the bigger picture');
    if (state === 'complete') list.push('Start it again');
    list.push('Clear it away');
    return list;
  }

  /** How strongly the city's sound should be present, 0..1. */
  get wholeness(): number {
    return ['awaken', 'seller', 'complete'].includes(this.quest.state) ? Math.min(1, this.model.activeLinks.length / CAPACITY) : 0;
  }

  /** For diagnostics and tests: the whole state of the scenario, in plain values. */
  snapshot(): Record<string, unknown> {
    return {
      active: this.active,
      lens: this.model.lensEnabled,
      links: this.model.activeLinks,
      credits: this.model.creditsRemaining,
      inspected: this.model.inspectedIds,
      paymentsSent: this.model.paymentsSent,
      arrivals: this.arrivals,
      lastRoute: this.model.lastRoute,
      routeMode: this.model.routeMode,
      role: this.model.role,
      card: this.cardId,
      sending: this.city.sending,
      unseen: this.city.unseen,
      sellerOffered: this.sellerOffered,
      guided: this.guided,
      watching: this.watching,
      story: this.storyCheck ? STORY_ELEMENTS.filter((e) => this.storyCheck!.marked.has(e)) : null,
      wider: this.city.widerProgress,
      lensProgress: this.city.lensProgress,
    };
  }

  update(dt: number, time: number, reducedMotion: boolean): void {
    if (this.active) {
      // A card is put away once the player has clearly walked on.
      if (this.cardId && this.cardOpenedAt) {
        const moved = Math.hypot(this.player.position.x - this.cardOpenedAt.x, this.player.position.z - this.cardOpenedAt.z);
        if (moved > 3.5) this.closeCard();
      }
      // If the player lingers after the city has answered, Quinn offers the next step anyway.
      if (this.quest.state === 'awaken' && !this.sellerOffered) {
        this.awakenTime += dt;
        if (this.awakenTime > (this.guided ? 15 : 22)) {
          this.sellerOffered = true;
          this.sayOnce('offer-seller', 0.2, false);
          this.changed();
        }
      }
      if (this.guided && this.ready) this.autopilot(dt);
      if (this.pathTarget) {
        const post = this.city.post(this.pathTarget);
        if (Math.hypot(post.x - this.player.position.x, post.z - this.player.position.z) <= REACH + 0.2) {
          this.pathTarget = null;
          this.guides.clearPath();
        }
      }
    }
    this.guides.update(time, reducedMotion);
  }
}
