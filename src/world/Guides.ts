import * as THREE from 'three';
import type { Vec2 } from '../core/navigation';
import { HEX, color } from './palette';

const MAX_DOTS = 48;

/**
 * Quinn's ways of pointing: a small marker that hovers over something, and a line of dots
 * on the floor leading to it. Both are shapes in motion, so neither relies on colour.
 */
export class Guides {
  readonly group = new THREE.Group();
  private beacon: THREE.Group;
  private dots: THREE.InstancedMesh;
  private path: Vec2[] = [];
  private beaconAt: THREE.Vector3 | null = null;
  private matrix = new THREE.Matrix4();
  private scale = new THREE.Vector3();
  private quat = new THREE.Quaternion();
  private at = new THREE.Vector3();

  constructor() {
    const red = new THREE.MeshBasicMaterial({ color: color(HEX.red), fog: false });
    this.beacon = new THREE.Group();
    // An open diamond: four thin bars. It turns and bobs above what it marks.
    const bar = new THREE.BoxGeometry(0.012, 0.2, 0.012);
    for (let i = 0; i < 4; i++) {
      const piece = new THREE.Mesh(bar, red);
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      piece.position.set(Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0);
      piece.rotation.z = a + (i % 2 === 0 ? -Math.PI / 4 : Math.PI / 4) + Math.PI / 2;
      this.beacon.add(piece);
    }
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.22, 0.006), red);
    stem.position.y = -0.27;
    this.beacon.add(stem);
    this.beacon.visible = false;

    this.dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.045, 20).rotateX(-Math.PI / 2), red, MAX_DOTS);
    this.dots.count = 0;
    this.dots.frustumCulled = false;
    this.group.add(this.beacon, this.dots);
  }

  setBeacon(at: THREE.Vector3 | null): void {
    this.beaconAt = at ? at.clone() : null;
    this.beacon.visible = at !== null;
  }

  get beaconOn(): boolean {
    return this.beaconAt !== null;
  }

  /** Lays dots along the given points on the floor. */
  showPath(points: Vec2[]): void {
    this.path = points.slice(0, MAX_DOTS);
    this.dots.count = this.path.length;
  }

  clearPath(): void {
    this.path = [];
    this.dots.count = 0;
  }

  get hasPath(): boolean {
    return this.path.length > 0;
  }

  /** The last point of the path, if there is one. */
  get pathEnd(): Vec2 | null {
    return this.path.length ? this.path[this.path.length - 1] : null;
  }

  update(time: number, reducedMotion: boolean): void {
    if (this.beaconAt) {
      const bob = reducedMotion ? 0 : Math.sin(time * 2.2) * 0.04;
      this.beacon.position.copy(this.beaconAt).setY(this.beaconAt.y + 0.42 + bob);
      this.beacon.rotation.y = reducedMotion ? 0 : time * 1.4;
    }
    for (let i = 0; i < this.path.length; i++) {
      // A slow wave runs along the dots toward the destination.
      const wave = reducedMotion ? 1 : 0.7 + 0.5 * Math.max(0, Math.sin(time * 3 - i * 0.55));
      this.at.set(this.path[i].x, 0.012, this.path[i].z);
      this.matrix.compose(this.at, this.quat, this.scale.setScalar(wave));
      this.dots.setMatrixAt(i, this.matrix);
    }
    if (this.path.length) this.dots.instanceMatrix.needsUpdate = true;
  }
}
