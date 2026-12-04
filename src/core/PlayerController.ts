import type * as THREE from 'three';
import type { Input } from './Input';
import { angleDelta, clamp, damp } from './math';
import { resolveCollisions, steer, yawToward, type Circle, type Vec2 } from './navigation';

const EYE_HEIGHT = 1.7;
const WALK_SPEED = 5.2;
const GUIDE_SPEED = 4.6;
const TURN_SPEED = 1.9;
const LOOK_SENSITIVITY = 0.0032;
const MAX_PITCH = 1.25;

export interface GuideOptions {
  /** Stop this far from the target. */
  standOff: number;
  /** Height to look at on arrival. */
  lookAtY?: number;
  onArrive?: () => void;
}

interface Guide {
  target: Vec2;
  opts: GuideOptions;
  arrived: boolean;
  settle: number;
}

/**
 * First-person walking on the plaza. Deliberately gentle: no head bob, no sprint, no jump.
 * Also provides optional guided movement: the player may ask to be walked somewhere, and
 * any movement key or drag hands control straight back.
 */
export class PlayerController {
  readonly position: Vec2 = { x: 0, z: 0 };
  yaw = 0;
  pitch = 0;
  /** Total distance walked and angle looked, used only to retire the onboarding hints. */
  walked = 0;
  looked = 0;
  private velX = 0;
  private velZ = 0;
  private guide: Guide | null = null;
  /** When set, the player cannot walk outside this circle. Used where the world is not loaded yet. */
  leash: Circle | null = null;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private input: Input,
    private obstacles: readonly Circle[],
    private boundsRadius: number,
  ) {}

  place(x: number, z: number, yawRad: number, pitchRad = 0): void {
    this.position.x = x;
    this.position.z = z;
    this.yaw = yawRad;
    this.pitch = pitchRad;
    this.velX = this.velZ = 0;
    this.guide = null;
    this.walked = this.looked = 0;
    this.syncCamera();
  }

  /** Unit vector the player is facing on the ground plane. */
  forward(): Vec2 {
    return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
  }

  get isGuided(): boolean {
    return this.guide !== null;
  }

  guideTo(target: Vec2, opts: GuideOptions): void {
    this.guide = { target, opts, arrived: false, settle: 0 };
  }

  cancelGuide(): void {
    this.guide = null;
  }

  update(dt: number, reducedMotion: boolean): void {
    const axes = this.input.axes();
    const look = this.input.consumeLook();
    const manual = axes.forward !== 0 || axes.strafe !== 0 || axes.turn !== 0 || look.dx !== 0 || look.dy !== 0;
    if (manual && this.guide) this.guide = null;

    // Dragging moves the view the way you would turn your head toward the cursor's travel.
    this.yaw -= look.dx * LOOK_SENSITIVITY;
    this.pitch = clamp(this.pitch - look.dy * LOOK_SENSITIVITY, -MAX_PITCH, MAX_PITCH);
    this.yaw -= axes.turn * TURN_SPEED * dt;
    this.looked += Math.abs(look.dx) * LOOK_SENSITIVITY + Math.abs(axes.turn) * TURN_SPEED * dt;

    let wishX = 0;
    let wishZ = 0;
    if (this.guide) {
      const w = this.updateGuide(dt, reducedMotion);
      wishX = w.x;
      wishZ = w.z;
    } else {
      const f = this.forward();
      const rx = -f.z;
      const rz = f.x;
      wishX = f.x * axes.forward + rx * axes.strafe;
      wishZ = f.z * axes.forward + rz * axes.strafe;
      const len = Math.hypot(wishX, wishZ);
      if (len > 1) {
        wishX /= len;
        wishZ /= len;
      }
      wishX *= WALK_SPEED;
      wishZ *= WALK_SPEED;
    }

    // Ease into and out of motion; an abrupt start or stop is uncomfortable in first person.
    this.velX = damp(this.velX, wishX, 9, dt);
    this.velZ = damp(this.velZ, wishZ, 9, dt);
    const before = { x: this.position.x, z: this.position.z };
    const next = resolveCollisions(
      { x: this.position.x + this.velX * dt, z: this.position.z + this.velZ * dt },
      this.obstacles,
      this.boundsRadius,
    );
    if (this.leash) {
      const dx = next.x - this.leash.x;
      const dz = next.z - this.leash.z;
      const d = Math.hypot(dx, dz);
      if (d > this.leash.r) {
        next.x = this.leash.x + (dx / d) * this.leash.r;
        next.z = this.leash.z + (dz / d) * this.leash.r;
      }
    }
    this.position.x = next.x;
    this.position.z = next.z;
    this.walked += Math.hypot(next.x - before.x, next.z - before.z);
    this.syncCamera();
  }

  private updateGuide(dt: number, reducedMotion: boolean): Vec2 {
    const g = this.guide!;
    const dist = Math.hypot(g.target.x - this.position.x, g.target.z - this.position.z);
    const turnRate = reducedMotion ? 2.2 : 3.6;

    if (!g.arrived && dist <= g.opts.standOff) g.arrived = true;

    if (g.arrived) {
      // Settle: face the thing we walked to, then hand back control.
      const wantYaw = yawToward(this.position, g.target);
      const wantPitch = Math.atan2((g.opts.lookAtY ?? EYE_HEIGHT) - EYE_HEIGHT, Math.max(dist, 0.5));
      const dYaw = angleDelta(this.yaw, wantYaw);
      this.yaw += dYaw * (1 - Math.exp(-turnRate * 1.6 * dt));
      this.pitch = damp(this.pitch, wantPitch, turnRate * 1.6, dt);
      g.settle += dt;
      if (Math.abs(dYaw) < 0.05 || g.settle > 1.6) {
        const done = g.opts.onArrive;
        this.guide = null;
        done?.();
      }
      return { x: 0, z: 0 };
    }

    const dir = steer(this.position, g.target, this.obstacles);
    const wantYaw = Math.atan2(-dir.x, -dir.z);
    this.yaw += angleDelta(this.yaw, wantYaw) * (1 - Math.exp(-turnRate * dt));
    this.pitch = damp(this.pitch, 0, turnRate, dt);
    // Slow for the last stretch so arrival is soft.
    const speed = GUIDE_SPEED * clamp((dist - g.opts.standOff) / 1.5 + 0.25, 0.25, 1);
    return { x: dir.x * speed, z: dir.z * speed };
  }

  private syncCamera(): void {
    this.camera.position.set(this.position.x, EYE_HEIGHT, this.position.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }
}
