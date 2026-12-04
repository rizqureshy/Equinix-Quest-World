import * as THREE from 'three';
import type { EventBus, WorldEvents } from '../../core/EventBus';
import type { InteractionSystem } from '../../core/Interaction';
import { clamp, damp, smoothstep } from '../../core/math';
import type { Circle } from '../../core/navigation';
import type { PlayerController } from '../../core/PlayerController';
import type { QuestRuntime } from '../../core/QuestRuntime';
import { BLANK_FOG_DENSITY, FOG_DENSITY } from '../../world/palette';
import { AWAKEN_DURATION, type World } from '../../world/World';
import { LAYOUT, THRESHOLD } from './manifest';

/** An entry in the non-spatial action list: everything required can be done from here. */
export interface QuestAction {
  id: string;
  label: string;
  run(): void;
}

interface EntityPoint {
  x: number;
  z: number;
  y: number;
  /** How close guided movement brings the player. */
  standOff: number;
}

const INTERACT_RANGE = 3.6;
const RELEASE_SPEED = 2.4;
/** Seconds for the city to load around the player once they step into the miniature. */
export const LOAD_DURATION = 6.8;

/** The beats of the first encounter in the Threshold. */
const enum Beat {
  Hello = 0,
  Walk = 1,
  Model = 2,
}

/**
 * Quest 000, "First Light". The unique behaviour of the arrival experience.
 *
 * It opens in the Threshold: a white space where Quinn says hello, asks the player to walk
 * over, and shows them the city in miniature. Stepping into the miniature loads the world.
 * Then: take the thread from the Keystone, carry it across the plaza, connect it to the
 * Nexus, and the city wakes. Reversible and replayable.
 *
 * The quest owns rules and timing. It reads state from QuestRuntime, moves along one
 * awakening timeline, and hands the world a description of the frame to draw.
 */
export class GenesisQuest {
  /** Position on the awakening timeline, 0..AWAKEN_DURATION. */
  awaken = 0;
  private carryBlend = 0;
  private stateTime = 0;
  private inGateway = false;
  private ringSounded = false;
  private hand = new THREE.Vector3();
  private readonly entities: Record<string, EntityPoint>;

  /** 0..1: how much of the world is still the unloaded white of the Threshold. */
  blank = 1;
  private beat: Beat = Beat.Hello;
  private beatTime = 0;
  private cued = false;
  private loadTime = 0;
  private modelPresence = 0;
  private readonly modelObstacle: Circle = { x: LAYOUT.model.x, z: LAYOUT.model.z, r: 0.85 };

  constructor(
    private bus: EventBus<WorldEvents>,
    private quest: QuestRuntime,
    private world: World,
    private player: PlayerController,
    interactions: InteractionSystem,
    /** Lets the quest wait for Quinn to finish a thought before moving the encounter on. */
    private companionBusy: () => boolean,
    /** False while Quinn's recorded voice is still loading, so the hello is not clipped. */
    private voiceReady: () => boolean = () => true,
  ) {
    const plaza = world.plaza;
    this.entities = {
      model: { x: LAYOUT.model.x, z: LAYOUT.model.z, y: world.threshold.modelTop.y, standOff: 1.9 },
      keystone: { x: LAYOUT.keystone.x, z: LAYOUT.keystone.z, y: plaza.keystoneTop.y, standOff: 2.3 },
      anchor: { x: LAYOUT.anchor.x, z: LAYOUT.anchor.z, y: plaza.anchorTop.y, standOff: 2.2 },
      gateway: { x: LAYOUT.gateway.x, z: LAYOUT.gateway.z, y: 2.5, standOff: 0.6 },
    };

    interactions.add({
      id: 'model',
      x: LAYOUT.model.x,
      z: LAYOUT.model.z,
      y: world.threshold.modelTop.y,
      range: 3.0,
      prompt: () => (quest.allows('enter-city') && this.beat >= Beat.Model ? 'Step into the city' : null),
      onInteract: () => this.perform('enter-city'),
    });
    interactions.add({
      id: 'keystone',
      x: LAYOUT.keystone.x,
      z: LAYOUT.keystone.z,
      y: plaza.keystoneTop.y,
      range: INTERACT_RANGE,
      prompt: () => {
        if (quest.allows('take-thread')) return 'Take the thread';
        if (quest.allows('drop-thread')) return 'Let the thread go';
        if (quest.allows('release-thread')) return 'Release the connection';
        return null;
      },
      onInteract: () => {
        if (quest.allows('take-thread')) this.perform('take-thread');
        else if (quest.allows('drop-thread')) this.perform('drop-thread');
        else if (quest.allows('release-thread')) this.perform('release-thread');
      },
    });
    interactions.add({
      id: 'anchor',
      x: LAYOUT.anchor.x,
      z: LAYOUT.anchor.z,
      y: plaza.anchorTop.y,
      range: INTERACT_RANGE,
      prompt: () => (quest.allows('connect-thread') ? 'Connect the thread to the Nexus' : null),
      onInteract: () => this.perform('connect-thread'),
    });

    bus.on('quest:state', () => {
      this.stateTime = 0;
      this.world.setHighlight(null);
      this.world.plaza.clearPath();
    });
  }

  private setBeat(beat: Beat): void {
    this.beat = beat;
    this.beatTime = 0;
    this.cued = false;
  }

  /** Brings the miniature city into the Threshold now, whatever Quinn was in the middle of. */
  revealModel(): void {
    if (this.quest.state === 'threshold' && this.beat < Beat.Model) this.setBeat(Beat.Model);
  }

  private beginLoading(): void {
    this.revealModel();
    this.modelPresence = Math.max(this.modelPresence, 0.6);
    this.loadTime = 0;
    this.quest.dispatch('enter-city');
    this.bus.emit('moment', { id: 'load' });
  }

  /** Leaves the Threshold at once, from anywhere in it. For returning players and non-spatial play. */
  skipThreshold(): boolean {
    if (!this.quest.allows('enter-city')) return false;
    this.beginLoading();
    return true;
  }

  entity(id: string): EntityPoint | undefined {
    return this.entities[id];
  }

  private near(id: string): boolean {
    const e = this.entities[id];
    return Math.hypot(e.x - this.player.position.x, e.z - this.player.position.z) <= INTERACT_RANGE + 0.4;
  }

  /**
   * The single entry point for changing quest progress. Refuses anything the current state
   * does not allow, and anything attempted from too far away.
   */
  perform(interactionId: string): boolean {
    if (!this.quest.allows(interactionId)) return false;
    switch (interactionId) {
      case 'enter-city':
        if (this.beat < Beat.Model || !this.near('model')) return false;
        this.beginLoading();
        return true;
      case 'take-thread':
        if (!this.near('keystone')) return false;
        this.quest.dispatch('take-thread');
        this.bus.emit('moment', { id: 'take' });
        return true;
      case 'drop-thread':
        this.quest.dispatch('drop-thread');
        this.bus.emit('moment', { id: 'drop' });
        return true;
      case 'connect-thread':
        if (!this.near('anchor')) return false;
        this.ringSounded = false;
        this.quest.dispatch('connect-thread');
        this.bus.emit('moment', { id: 'connect' });
        return true;
      case 'release-thread':
        if (!this.near('keystone')) return false;
        this.quest.dispatch('release-thread');
        this.bus.emit('moment', { id: 'release' });
        return true;
    }
    return false;
  }

  /**
   * Shows the awakening again from the start. Only possible once the city is awake;
   * completion is never lost by replaying.
   */
  replayAwakening(): boolean {
    if (!this.quest.can('replay')) return false;
    this.awaken = 0;
    this.ringSounded = false;
    this.quest.dispatch('replay');
    this.bus.emit('moment', { id: 'connect' });
    return true;
  }

  /** Walks the player to an entity, then optionally performs an interaction there. */
  guideTo(entityId: string, thenPerform?: string): void {
    const e = this.entities[entityId];
    if (!e) return;
    if (entityId === 'model') this.revealModel();
    this.player.guideTo(
      { x: e.x, z: e.z },
      {
        standOff: e.standOff,
        lookAtY: e.y,
        onArrive: thenPerform ? () => this.perform(thenPerform) : undefined,
      },
    );
  }

  /** The primary place of interest right now, for the "walk me there" key. */
  guideToPrimary(): void {
    const first = this.quest.def.destinations[0];
    if (first) this.guideTo(first);
  }

  /** What can be done right now, without any spatial skill. */
  actions(): QuestAction[] {
    const q = this.quest;
    const list: QuestAction[] = [];
    if (q.allows('enter-city')) {
      list.push({
        id: 'enter-city',
        label: 'Walk to the little city and step in',
        run: () => this.guideTo('model', 'enter-city'),
      });
      list.push({ id: 'skip-threshold', label: 'Skip ahead to the city', run: () => this.skipThreshold() });
    }
    if (q.allows('take-thread')) {
      list.push({
        id: 'take-thread',
        label: 'Go to the Keystone and take the thread',
        run: () => this.guideTo('keystone', 'take-thread'),
      });
    }
    if (q.allows('connect-thread')) {
      list.push({
        id: 'connect-thread',
        label: 'Carry the thread to the Nexus and connect it',
        run: () => this.guideTo('anchor', 'connect-thread'),
      });
    }
    if (q.allows('drop-thread')) {
      list.push({ id: 'drop-thread', label: 'Let the thread go', run: () => this.perform('drop-thread') });
    }
    if (q.allows('release-thread')) {
      list.push({
        id: 'release-thread',
        label: 'Go to the Keystone and release the connection',
        run: () => this.guideTo('keystone', 'release-thread'),
      });
    }
    if (q.state === 'exploring' || q.state === 'awake') {
      list.push({ id: 'walk-gateway', label: 'Walk to the district gateway', run: () => this.guideTo('gateway') });
      list.push({ id: 'walk-nexus', label: 'Walk to the foot of the Nexus', run: () => this.guideTo('anchor') });
    }
    return list;
  }

  /**
   * Finds the entity nearest to a ray from the camera, for click-to-walk.
   * Pure geometry: no meshes are raycast.
   */
  pick(origin: THREE.Vector3, direction: THREE.Vector3): string | null {
    let best: string | null = null;
    let bestMiss = 1.5;
    const p = new THREE.Vector3();
    const inThreshold = this.quest.state === 'threshold';
    for (const [id, e] of Object.entries(this.entities)) {
      // Only what exists right now can be clicked: the miniature in the Threshold, the city after it.
      if ((id === 'model') !== inThreshold) continue;
      if (id === 'model' && this.beat < Beat.Model) continue;
      p.set(e.x, Math.min(e.y, 1.6), e.z).sub(origin);
      const along = p.dot(direction);
      if (along < 0.5) continue;
      const miss = Math.sqrt(Math.max(0, p.lengthSq() - along * along));
      if (miss < bestMiss) {
        best = id;
        bestMiss = miss;
      }
    }
    return best;
  }

  reset(): void {
    this.awaken = 0;
    this.carryBlend = 0;
    this.stateTime = 0;
    this.inGateway = false;
    this.blank = 1;
    this.setBeat(Beat.Hello);
    this.loadTime = 0;
    this.modelPresence = 0;
    this.setModelObstacle(false);
    this.player.leash = null;
    this.world.setHighlight(null);
    this.world.plaza.clearPath();
  }

  private setModelObstacle(present: boolean): void {
    const list = this.world.plaza.obstacles;
    const at = list.indexOf(this.modelObstacle);
    if (present && at < 0) list.push(this.modelObstacle);
    else if (!present && at >= 0) list.splice(at, 1);
  }

  /** The first encounter, one beat at a time. Each beat ends on what the player does, with a patient timeout. */
  private updateThreshold(dt: number): void {
    this.beatTime += dt;
    const p = this.player.position;
    const cue = (key: string, station: { x: number; y: number; z: number }): void => {
      this.cued = true;
      this.bus.emit('companion:cue', { key, station });
    };

    if (this.beat === Beat.Hello) {
      if (!this.cued && this.beatTime > 1.4 && (this.voiceReady() || this.beatTime > 4)) {
        cue('threshold-hello', THRESHOLD.stations.hello);
      }
      const responded = this.player.looked > 0.9 || this.player.walked > 1.5 || this.beatTime > 22;
      if (this.cued && this.beatTime > 3 && !this.companionBusy() && responded) this.setBeat(Beat.Walk);
    } else if (this.beat === Beat.Walk) {
      const s = THRESHOLD.stations.walk;
      const close = Math.hypot(s.x - p.x, s.z - p.z) < 3.2;
      if (close || this.beatTime > 26) this.setBeat(Beat.Model);
      else if (!this.cued) cue('threshold-walk', s);
    } else if (!this.cued && this.beatTime > 0.4) {
      cue('threshold-model', THRESHOLD.stations.model);
    }

    this.modelPresence = damp(this.modelPresence, this.beat >= Beat.Model ? 1 : 0, 2.4, dt);
    this.setModelObstacle(this.beat >= Beat.Model);
  }

  /** 0..1: how close the carried thread is to the anchor. Drives the thread's rising tone. */
  get nearness(): number {
    const a = this.entities.anchor;
    const d = Math.hypot(a.x - this.player.position.x, a.z - this.player.position.z);
    return 1 - clamp((d - 2) / 24, 0, 1);
  }

  get carrying(): number {
    return this.carryBlend;
  }

  update(dt: number, time: number, camera: THREE.PerspectiveCamera, reducedMotion: boolean, viewportHeight: number): void {
    const state = this.quest.state;
    this.stateTime += dt;

    // The Threshold, and the load that ends it. One timeline, like the awakening.
    let fogDensity = FOG_DENSITY;
    let floorReveal = 999;
    let modelGrow = 0;
    if (state === 'threshold') {
      this.updateThreshold(dt);
      this.blank = 1;
      fogDensity = BLANK_FOG_DENSITY;
      floorReveal = -10;
    } else if (state === 'loading') {
      this.loadTime += dt;
      const L = this.loadTime;
      modelGrow = smoothstep(0, 1.3, L);
      // First the white burns off the floor, from the Nexus outward and under the player's feet.
      floorReveal = -10 + smoothstep(0.9, 4.0, L) * 70;
      // Then the air clears, on a curve, so the Nexus and the skyline arrive out of the white.
      fogDensity = BLANK_FOG_DENSITY * Math.pow(FOG_DENSITY / BLANK_FOG_DENSITY, smoothstep(1.5, 6.2, L));
      this.blank = 1 - smoothstep(2.2, 6.2, L);
      this.setModelObstacle(false);
      if (L >= LOAD_DURATION) this.quest.dispatch('loaded');
    } else {
      this.blank = 0;
      this.modelPresence = 0;
    }
    this.player.leash = state === 'threshold' || state === 'loading' ? THRESHOLD.leash : null;

    // The awakening timeline only ever moves because of the authoritative quest state.
    if (state === 'awakening') {
      this.awaken = Math.min(AWAKEN_DURATION, this.awaken + dt);
      if (!this.ringSounded && this.awaken >= 2.9) {
        this.ringSounded = true;
        this.bus.emit('moment', { id: 'ring' });
      }
      if (this.awaken >= AWAKEN_DURATION) this.quest.dispatch('awakened');
    } else if (state === 'releasing') {
      this.awaken = Math.max(0, this.awaken - dt * RELEASE_SPEED);
      if (this.awaken <= 0) this.quest.dispatch('quieted');
    } else if (state === 'awake') {
      this.awaken = AWAKEN_DURATION;
    } else {
      this.awaken = 0;
    }

    this.carryBlend = damp(this.carryBlend, state === 'carrying' ? 1 : 0, 6, dt);

    // The thread: from the keystone to the player's hand, or to the anchor once connected.
    const plaza = this.world.plaza;
    const connected = state === 'awakening' || state === 'awake' || state === 'releasing';
    if (connected) {
      const alpha = 1 - smoothstep(0, 0.9, this.awaken);
      this.world.strand.update(plaza.keystoneTop, plaza.anchorTop, camera, time, alpha, !reducedMotion, false);
    } else {
      // Held low and to the right, where a hand would be.
      this.hand.set(0.36, -0.4, -1.0).applyQuaternion(camera.quaternion).add(camera.position);
      this.world.strand.update(plaza.keystoneTop, this.hand, camera, time, this.carryBlend, !reducedMotion, true);
    }

    // Zone: the gateway at the plaza edge.
    const g = this.entities.gateway;
    const atGateway = Math.hypot(g.x - this.player.position.x, g.z - this.player.position.z) < 7;
    if (atGateway && !this.inGateway) this.bus.emit('zone', { id: 'gateway' });
    this.inGateway = atGateway;

    this.world.update({
      time,
      dt,
      reducedMotion,
      awaken: this.awaken,
      carrying: this.carryBlend,
      viewportHeight,
      blank: this.blank,
      fogDensity,
      floorReveal,
      model: this.modelPresence,
      modelGrow,
    });
  }
}
