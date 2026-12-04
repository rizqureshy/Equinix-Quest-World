import * as THREE from 'three';
import { HEX, color } from '../../world/palette';

const SEGMENTS = 36;

/**
 * A thread of red between two points that sags and sways like something held.
 * Drawn as a camera-facing ribbon rebuilt each frame; cheap at this size.
 */
export class Strand {
  readonly mesh: THREE.Mesh;
  private positions: Float32Array;
  private points: THREE.Vector3[] = [];
  private tangent = new THREE.Vector3();
  private toCam = new THREE.Vector3();
  private side = new THREE.Vector3();

  constructor() {
    const n = SEGMENTS + 1;
    this.positions = new Float32Array(n * 2 * 3);
    const indices: number[] = [];
    for (let i = 0; i < n; i++) {
      if (i < SEGMENTS) {
        const k = i * 2;
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
      this.points.push(new THREE.Vector3());
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setIndex(indices);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: color(HEX.red), side: THREE.DoubleSide, fog: false }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  hide(): void {
    this.mesh.visible = false;
  }

  /** Draws the thread from `a` (fixed) to `b` (held). `sway` is off for reduced motion. */
  update(a: THREE.Vector3, b: THREE.Vector3, camera: THREE.Camera, time: number, sway: boolean): void {
    this.mesh.visible = true;
    const length = a.distanceTo(b);
    const sag = Math.min(0.9, length * 0.06);
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      const p = this.points[i].lerpVectors(a, b, t);
      const hang = Math.sin(t * Math.PI);
      p.y -= sag * hang;
      if (sway) {
        p.x += Math.sin(time * 1.3 + t * 5.0) * 0.04 * hang;
        p.y += Math.sin(time * 1.9 + t * 7.0) * 0.03 * hang;
      }
    }
    const camPos = camera.position;
    for (let i = 0; i <= SEGMENTS; i++) {
      const p = this.points[i];
      this.tangent.subVectors(this.points[Math.min(SEGMENTS, i + 1)], this.points[Math.max(0, i - 1)]);
      this.toCam.subVectors(camPos, p);
      this.side.crossVectors(this.tangent, this.toCam).normalize();
      // Keep a minimum apparent width in the distance so the thread never disappears.
      const width = Math.min(0.02, Math.max(0.0035, this.toCam.length() * 0.0028));
      this.side.multiplyScalar(width);
      this.positions.set([p.x - this.side.x, p.y - this.side.y, p.z - this.side.z, p.x + this.side.x, p.y + this.side.y, p.z + this.side.z], i * 6);
    }
    (this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }
}
