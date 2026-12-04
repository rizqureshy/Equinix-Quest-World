import * as THREE from 'three';
import type { EventBus, WorldEvents } from '../../core/EventBus';
import type { InteractionSystem } from '../../core/Interaction';
import { clamp, damp, smoothstep } from '../../core/math';
import type { PlayerController } from '../../core/PlayerController';
import type { QuestRuntime } from '../../core/QuestRuntime';
import { AWAKEN_DURATION, type World } from '../../world/World';
import { LAYOUT } from './manifest';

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

/**
 * Quest 000, "First Light". The unique behaviour of the arrival experience:
 * take the thread from the Keystone, carry it across the plaza, connect it to the Nexus,
 * and the city wakes. Reversible and replayable.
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

  constructor(
    private bus: EventBus<WorldEvents>,
    private quest: QuestRuntime,
    private world: World,
    private player: PlayerController,
    interactions: InteractionSystem,
    /** Lets the quest wait for Quinn's welcome before the world opens up. */
    private companionBusy: () => boolean,
  ) {
    const plaza = world.plaza;
    this.entities = {
      keystone: { x: LAYOUT.keystone.x, z: LAYOUT.keystone.z, y: plaza.keystoneTop.y, standOff: 2.3 },
      anchor: { x: LAYOUT.anchor.x, z: LAYOUT.anchor.z, y: plaza.anchorTop.y, standOff: 2.2 },
      gateway: { x: LAYOUT.gateway.x, z: LAYOUT.gateway.z, y: 2.5, standOff: 0.6 },
    };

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
      this.world.plaza.setHighlight(null);
      this.world.plaza.clearPath();
    });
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
    for (const [id, e] of Object.entries(this.entities)) {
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
    this.world.plaza.setHighlight(null);
    this.world.plaza.clearPath();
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

    // Arrival ends once Quinn has said hello, or as soon as the player sets off on their own.
    if (state === 'arrival') {
      const wandered = this.stateTime > 2 && this.player.walked > 4;
      const welcomed = this.stateTime > 5 && !this.companionBusy();
      if (wandered || welcomed) this.quest.dispatch('settled');
    }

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

    this.world.update({ time, dt, reducedMotion, awaken: this.awaken, carrying: this.carryBlend, viewportHeight });
  }
}
