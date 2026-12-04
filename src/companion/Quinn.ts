import * as THREE from 'three';
import { damp } from '../core/math';
import type { Vec2 } from '../core/navigation';
import { HEX, color } from '../world/palette';

/**
 * Visible states of the companion. `listening` is reserved for optional live voice;
 * the scripted Quinn in this build never enters it, but its look is defined here.
 */
export type QuinnState = 'idle' | 'speaking' | 'thinking' | 'listening' | 'quiet';

function haloTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.2, 'rgba(210,235,255,0.45)');
  g.addColorStop(0.6, 'rgba(125,172,201,0.1)');
  g.addColorStop(1, 'rgba(125,172,201,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Quinn's placeholder body: a small cool-white orb with two fine orbiting rings.
 * Cool and round where the city is crimson and angular, so Quinn is never mistaken
 * for architecture. This is a concept manifestation, not an approved asset.
 */
export class Quinn {
  readonly group = new THREE.Group();
  state: QuinnState = 'idle';
  /** When set, Quinn drifts out toward this point instead of staying at the player's side. */
  leadTarget: THREE.Vector3 | null = null;
  /** When set, Quinn waits at this exact spot, whatever the player does. */
  stayAt: THREE.Vector3 | null = null;
  /**
   * 0..1: drawn as dark ink rather than light. A glowing orb is invisible against the white
   * of the Threshold, so there Quinn is a small dark shape; the same shape, only inverted.
   */
  ink = 0;

  private core: THREE.Mesh;
  private coreMat: THREE.MeshBasicMaterial;
  private halo: THREE.Sprite;
  private ringA: THREE.Mesh;
  private ringB: THREE.Mesh;
  private light: THREE.PointLight;
  private presence = 0;
  private wantPresence = 0;
  private energy = 0.6;
  private target = new THREE.Vector3();
  private placed = false;
  private readonly baseColor = color(0xdff1ff);
  private readonly inkColor = color(0x16202f);
  private readonly ringColor = color(HEX.blue).multiplyScalar(1.5);
  private readonly ringInk = color(0x3a5d86);
  private ringMat: THREE.MeshBasicMaterial;

  constructor() {
    this.coreMat = new THREE.MeshBasicMaterial({ color: this.baseColor.clone().multiplyScalar(2), fog: false });
    this.core = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), this.coreMat);
    this.halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: haloTexture(),
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0.9,
        fog: false,
      }),
    );
    this.ringMat = new THREE.MeshBasicMaterial({ color: this.ringColor.clone(), fog: false });
    this.ringA = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.005, 6, 48), this.ringMat);
    this.ringB = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.004, 6, 48), this.ringMat);
    this.light = new THREE.PointLight(0xa8d4ff, 0, 9, 2);
    this.group.add(this.core, this.halo, this.ringA, this.ringB, this.light);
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
    this.group.visible = false;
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
      this.target.set(player.x + (dx / dist) * reach, 1.75, player.z + (dz / dist) * reach);
    } else {
      const ahead = quiet ? 1.4 : 2.9;
      const aside = quiet ? 2.6 : 1.5;
      this.target.set(player.x + forward.x * ahead + rx * aside, quiet ? 1.25 : 1.55, player.z + forward.z * ahead + rz * aside);
    }
    if (!this.placed) {
      this.group.position.copy(this.target);
      this.placed = true;
    }
    const follow = this.stayAt ? 1.3 : this.leadTarget ? 1.6 : 2.2;
    this.group.position.x = damp(this.group.position.x, this.target.x, follow, dt);
    this.group.position.z = damp(this.group.position.z, this.target.z, follow, dt);
    const bob = reducedMotion ? 0 : Math.sin(time * 1.3) * 0.05;
    this.group.position.y = damp(this.group.position.y, this.target.y + bob, 3, dt);

    // Each state has its own shape of motion, so it reads without relying on colour.
    let wantEnergy = 0.6;
    let spin = 0.6;
    let flatten = 0;
    if (this.state === 'speaking') {
      wantEnergy = reducedMotion ? 1.0 : 0.85 + 0.35 * Math.abs(Math.sin(time * 9) * Math.sin(time * 3.1));
      spin = 1.2;
    } else if (this.state === 'thinking') {
      wantEnergy = 0.45;
      spin = 4.5;
    } else if (this.state === 'listening') {
      wantEnergy = 0.9;
      spin = 0.2;
      flatten = 1;
    } else if (quiet) {
      wantEnergy = 0.25;
      spin = 0.2;
    }
    this.energy = damp(this.energy, wantEnergy, 10, dt);
    const e = this.energy * this.presence;
    const motion = reducedMotion ? time * 0.15 : time;

    const ink = this.ink;
    this.coreMat.color
      .copy(this.baseColor)
      .multiplyScalar(0.5 + e * 0.8)
      .lerp(this.inkColor, ink);
    this.ringMat.color.copy(this.ringColor).lerp(this.ringInk, ink);
    // As ink, Quinn is a little larger and pulses in size instead of brightness.
    this.core.scale.setScalar(this.presence * (0.8 + e * 0.35) * (1 + ink * 0.45));
    this.halo.scale.setScalar(this.presence * (0.28 + e * 0.3));
    (this.halo.material as THREE.SpriteMaterial).opacity = (0.25 + e * 0.45) * (1 - ink);
    this.light.intensity = e * 2.0 * (1 - ink);
    this.ringA.rotation.set(damp(this.ringA.rotation.x, flatten ? Math.PI / 2 : 1.1, 4, dt), motion * spin, 0);
    this.ringB.rotation.set(damp(this.ringB.rotation.x, flatten ? Math.PI / 2 : -0.5, 4, dt), -motion * spin * 0.7, 0.6);
    const ringSize = this.presence * (1 + ink * 0.3);
    this.ringA.scale.setScalar(ringSize);
    this.ringB.scale.setScalar(ringSize * (flatten ? 1.5 : 1));
  }
}
