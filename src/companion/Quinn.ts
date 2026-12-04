import * as THREE from 'three';
import { damp } from '../core/math';
import type { Vec2 } from '../core/navigation';
import { HEX, color } from '../world/palette';

/**
 * Visible states of the companion. `working` is Quinn changing the world;
 * `listening` is Quinn waiting on a spoken or typed request.
 */
export type QuinnState = 'idle' | 'speaking' | 'thinking' | 'listening' | 'working' | 'quiet';

/**
 * Quinn's body: a small polished red sphere with two fine metal rings.
 * In a world of white planes and straight lines, Quinn is the one round, coloured, moving
 * thing, so is never mistaken for architecture. A concept manifestation, not an approved asset.
 */
export class Quinn {
  readonly group = new THREE.Group();
  state: QuinnState = 'idle';
  /** When set, Quinn drifts out toward this point instead of staying at the player's side. */
  leadTarget: THREE.Vector3 | null = null;
  /** When set, Quinn waits at this exact spot, whatever the player does. */
  stayAt: THREE.Vector3 | null = null;

  private core: THREE.Mesh;
  private ringA: THREE.Mesh;
  private ringB: THREE.Mesh;
  private presence = 0;
  private wantPresence = 0;
  private energy = 0.6;
  private spread = 1;
  private spinA = 0;
  private spinB = 0;
  private target = new THREE.Vector3();
  private placed = false;

  constructor() {
    const lacquer = new THREE.MeshPhysicalMaterial({
      color: color(HEX.red),
      roughness: 0.2,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      emissive: color(HEX.red),
      emissiveIntensity: 0.12,
    });
    this.core = new THREE.Mesh(new THREE.SphereGeometry(0.12, 48, 32), lacquer);
    this.core.castShadow = true;
    const metal = new THREE.MeshStandardMaterial({ color: color(0xe2e6eb), roughness: 0.16, metalness: 1 });
    this.ringA = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.0055, 10, 96), metal);
    this.ringB = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.004, 10, 96), metal);
    this.ringA.castShadow = this.ringB.castShadow = true;
    this.group.add(this.core, this.ringA, this.ringB);
    this.group.visible = false;
  }

  appear(): void {
    this.wantPresence = 1;
  }

  vanish(): void {
    this.wantPresence = 0;
    this.presence = 0;
    this.placed = false;
    this.stayAt = null;
    this.leadTarget = null;
    this.group.visible = false;
  }

  /** Where Quinn is, on the floor. */
  get floorPosition(): Vec2 {
    return { x: this.group.position.x, z: this.group.position.z };
  }

  update(dt: number, time: number, player: Vec2, forward: Vec2, reducedMotion: boolean): void {
    this.presence = damp(this.presence, this.wantPresence, 2.5, dt);
    this.group.visible = this.presence > 0.01;
    if (!this.group.visible) return;

    // Where Quinn wants to be: just ahead and to the right, or out toward a point of interest.
    const quiet = this.state === 'quiet';
    const rx = -forward.z;
    const rz = forward.x;
    if (this.stayAt) {
      this.target.copy(this.stayAt);
    } else if (this.leadTarget && !quiet) {
      const dx = this.leadTarget.x - player.x;
      const dz = this.leadTarget.z - player.z;
      const dist = Math.hypot(dx, dz) || 1;
      const reach = Math.min(5.5, Math.max(0, dist - 1.6));
      this.target.set(player.x + (dx / dist) * reach, 1.7, player.z + (dz / dist) * reach);
    } else {
      const ahead = quiet ? 1.4 : 2.7;
      const aside = quiet ? 2.6 : 1.35;
      this.target.set(player.x + forward.x * ahead + rx * aside, quiet ? 1.2 : 1.5, player.z + forward.z * ahead + rz * aside);
    }
    if (!this.placed) {
      this.group.position.copy(this.target);
      this.placed = true;
    }
    const follow = this.stayAt ? 1.5 : this.leadTarget ? 1.6 : 2.2;
    this.group.position.x = damp(this.group.position.x, this.target.x, follow, dt);
    this.group.position.z = damp(this.group.position.z, this.target.z, follow, dt);
    const bob = reducedMotion ? 0 : Math.sin(time * 1.3) * 0.045;
    this.group.position.y = damp(this.group.position.y, this.target.y + bob, 3, dt);

    // Each state has its own shape of motion, so it reads without relying on colour.
    let wantEnergy = 0.5;
    let spin = 0.5;
    let wantSpread = 1;
    let tiltA = 1.1;
    let tiltB = -0.5;
    if (this.state === 'speaking') {
      wantEnergy = reducedMotion ? 0.8 : 0.6 + 0.4 * Math.abs(Math.sin(time * 9) * Math.sin(time * 3.1));
      spin = 1.1;
    } else if (this.state === 'thinking') {
      spin = 4.2;
    } else if (this.state === 'working') {
      // Changing the world: the rings open wide and turn fast.
      wantEnergy = 1;
      spin = 6.5;
      wantSpread = 1.7;
    } else if (this.state === 'listening') {
      // Both rings lie flat and still, like a dish turned to the player.
      wantEnergy = 0.8;
      spin = 0;
      wantSpread = 1.25;
      tiltA = tiltB = Math.PI / 2;
    } else if (quiet) {
      wantEnergy = 0.2;
      spin = 0.15;
      wantSpread = 0.72;
    }
    this.energy = damp(this.energy, wantEnergy, 10, dt);
    this.spread = damp(this.spread, wantSpread, 4, dt);
    const rate = reducedMotion ? 0.2 : 1;
    this.spinA += dt * spin * rate;
    this.spinB -= dt * spin * rate * 0.7;

    this.core.scale.setScalar(this.presence * (0.9 + this.energy * 0.22));
    this.ringA.rotation.set(damp(this.ringA.rotation.x, tiltA, 4, dt), this.spinA, 0);
    this.ringB.rotation.set(damp(this.ringB.rotation.x, tiltB, 4, dt), this.spinB, 0.6);
    this.ringA.scale.setScalar(this.presence * this.spread);
    this.ringB.scale.setScalar(this.presence * this.spread);
  }
}
