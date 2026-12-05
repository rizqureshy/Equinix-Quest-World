import * as THREE from 'three';
import { smoothstep } from '../core/math';
import type { Vec2 } from '../core/navigation';
import { HEX, color } from './palette';

/**
 * Where the player is standing, for when they are looking from above and can no longer see
 * through their own eyes: a fine ring on the floor with a small red point showing which way
 * they face. It is not there at eye level, and grows a little as the view rises so that it
 * can still be found from far up.
 */
export class PlayerMarker {
  readonly group = new THREE.Group();
  private ring: THREE.MeshBasicMaterial;
  private tick: THREE.MeshBasicMaterial;

  constructor() {
    this.ring = new THREE.MeshBasicMaterial({ color: color(HEX.graphite), transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.tick = new THREE.MeshBasicMaterial({ color: color(HEX.red), transparent: true, opacity: 0, depthWrite: false, fog: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.34, 48), this.ring);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), this.ring);
    // A small arrowhead just outside the ring, pointing the way the player faces (-z).
    const head = new THREE.Shape();
    head.moveTo(0, 0.6);
    head.lineTo(0.11, 0.42);
    head.lineTo(-0.11, 0.42);
    head.closePath();
    const tick = new THREE.Mesh(new THREE.ShapeGeometry(head), this.tick);
    for (const mesh of [ring, dot, tick]) {
      mesh.rotation.x = -Math.PI / 2;
      mesh.renderOrder = 5;
      this.group.add(mesh);
    }
    this.group.position.y = 0.02;
    this.group.visible = false;
  }

  update(at: Vec2, yaw: number, lift: number): void {
    const shown = smoothstep(0.06, 0.24, lift);
    this.group.visible = shown > 0.01;
    if (!this.group.visible) return;
    this.group.position.x = at.x;
    this.group.position.z = at.z;
    this.group.rotation.y = yaw;
    this.group.scale.setScalar(1 + lift * 2.4);
    this.ring.opacity = shown * 0.7;
    this.tick.opacity = shown;
  }
}
