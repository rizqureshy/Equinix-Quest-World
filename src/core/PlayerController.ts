import type * as THREE from 'three';
import type { Input } from './Input';
import { angleDelta, clamp, damp } from './math';
import { resolveCollisions, steer, yawToward, type Circle, type Vec2 } from './navigation';

const EYE_HEIGHT = 1.7;
const WALK_SPEED = 5.2;
const GUIDE_SPEED = 4.6;
const TURN_SPEED = 1.7;
const LOOK_SENSITIVITY = 0.0026;
const MAX_PITCH = 1.25;
/** How quickly the picture catches up with where it has been asked to look. Softens every turn. */
const LOOK_EASE = 14;
/** How quickly the view rises and falls, per second. */
const LIFT_EASE = 2.6;
/** One step of the height keys, and how far one notch of a wheel goes. */
const LIFT_STEP = 0.125;
const LIFT_PER_WHEEL_PIXEL = 0.0009;

/**
 * The three named heights. The view can rest anywhere between them:
 * 0 is standing eye level, 1 looks almost straight down from far above.
 */
export const VIEW_HEIGHTS = { eye: 0, overview: 0.5, above: 1 } as const;
export type ViewName = keyof typeof VIEW_HEIGHTS;

/** Where the eye is, and where it looks, for a given height of view. Pure, so it can be tested. */
export function viewFor(lift: number): { back: number; up: number; lead: number; pitch: number } {
  const l = clamp(lift, 0, 1);
  // Distance from the player grows a little faster than the angle, so the first part of the
  // rise is an over-the-shoulder view and the last part pulls right back.
  const distance = 26 * Math.pow(l, 1.2);
  const elevation = 1.28 * Math.pow(l, 0.9);
  const back = distance * Math.cos(elevation);
  const up = distance * Math.sin(elevation);
  // Look at a point on the ground ahead of the player, so what is in front is what is framed.
  const lead = distance * 0.7 * (1 - 0.7 * l);
  // The camera looks at a point ahead of the player that sinks from eye height to waist height
  // over the first fifth of the rise, and is never closer than a stride or so. Without that,
  // the first instant of leaving eye level would have it staring at the floor.
  const aim = EYE_HEIGHT + (1 - EYE_HEIGHT) * Math.min(1, l / 0.2);
  const pitch = -Math.atan2(EYE_HEIGHT + up - aim, back + lead + 1.2 * (1 - l)) + 0;
  return { back, up, lead, pitch };
}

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
 * Walking in the Canvas, and the view of it. Deliberately gentle: no head bob, no sprint,
 * no jump, and every turn is eased.
 *
 * The view has a height. At 0 it is the player's own eyes. As it rises, the eye lifts up and
 * back behind the player and tilts down, until at 1 it looks almost straight down from far
 * above. The player still walks and turns exactly as before; only where they are seen from
 * changes. The world may suggest a height (when something is loaded, for instance) and the
 * player may always choose their own.
 *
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
  /** The height of the view right now, 0..1, and the height it is moving toward. */
  lift = 0;
  liftTarget = 0;
  /** True while the height is one the world suggested; false once the player has chosen their own. */
  liftIsSuggested = true;
  private viewYaw = 0;
  private viewPitch = 0;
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
    this.viewYaw = yawRad;
    this.viewPitch = pitchRad;
    this.syncCamera();
  }

  /** The player chooses a height for the view. It stays until the world next has reason to suggest one. */
  chooseLift(lift: number): void {
    this.liftTarget = clamp(lift, 0, 1);
    this.liftIsSuggested = false;
  }

  /**
   * The world suggests a height: something has arrived that is better seen from further back.
   * With `evenIfChosen` it replaces the player's own choice (a new place has been loaded);
   * without it, a player who has set their own height is left alone.
   */
  suggestLift(lift: number, evenIfChosen = false): void {
    if (!this.liftIsSuggested && !evenIfChosen) return;
    this.liftTarget = clamp(lift, 0, 1);
    this.liftIsSuggested = true;
  }

  /** The name of the nearest resting height, for a label. */
  get viewName(): ViewName {
    return this.liftTarget < 0.2 ? 'eye' : this.liftTarget < 0.78 ? 'overview' : 'above';
  }

  /** Steps through eye level, overview and from above, in that order, and round again. */
  cycleView(): void {
    const next: ViewName = this.viewName === 'eye' ? 'overview' : this.viewName === 'overview' ? 'above' : 'eye';
    this.chooseLift(VIEW_HEIGHTS[next]);
  }

  /** Raises (positive) or lowers the view by a number of steps. */
  stepLift(steps: number): void {
    this.chooseLift(this.liftTarget + steps * LIFT_STEP);
  }

  /** Puts the view at a height at once, with no travel. */
  snapLift(lift: number): void {
    this.lift = this.liftTarget = clamp(lift, 0, 1);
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
    const zoom = this.input.consumeZoom();
    if (zoom !== 0) this.chooseLift(this.liftTarget + zoom * LIFT_PER_WHEEL_PIXEL);
    // A large move of the eye is exactly what reduced motion asks to avoid: change height at once.
    this.lift = reducedMotion ? this.liftTarget : damp(this.lift, this.liftTarget, LIFT_EASE, dt);
    if (Math.abs(this.lift - this.liftTarget) < 0.0005) this.lift = this.liftTarget;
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
    // The picture follows the heading a moment behind it, so no turn is ever abrupt.
    const ease = 1 - Math.exp(-LOOK_EASE * dt);
    this.viewYaw += angleDelta(this.viewYaw, this.yaw) * ease;
    this.viewPitch += (this.pitch - this.viewPitch) * ease;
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
    const view = viewFor(this.lift);
    const fx = -Math.sin(this.viewYaw);
    const fz = -Math.cos(this.viewYaw);
    this.camera.position.set(this.position.x - fx * view.back, EYE_HEIGHT + view.up, this.position.z - fz * view.back);
    // The player's own tilt of the head counts for less the higher the view is.
    const pitch = clamp(view.pitch + this.viewPitch * (1 - 0.55 * this.lift), -1.5, MAX_PITCH);
    this.camera.rotation.set(pitch, this.viewYaw, 0);
  }
}
