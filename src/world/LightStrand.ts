import * as THREE from 'three';
import { HEX, color } from './palette';

const SEGMENTS = 40;

/**
 * A strand of light between two points that sags and sways like something held.
 * Drawn as a camera-facing ribbon rebuilt each frame; cheap at this size.
 */
export class LightStrand {
  readonly mesh: THREE.Mesh;
  readonly knot: THREE.Mesh;
  private positions: Float32Array;
  private material: THREE.ShaderMaterial;
  private knotMat: THREE.MeshBasicMaterial;
  private points: THREE.Vector3[] = [];
  private tangent = new THREE.Vector3();
  private toCam = new THREE.Vector3();
  private side = new THREE.Vector3();

  constructor() {
    const n = SEGMENTS + 1;
    this.positions = new Float32Array(n * 2 * 3);
    const uvs = new Float32Array(n * 2 * 2);
    const indices: number[] = [];
    for (let i = 0; i < n; i++) {
      uvs.set([i / SEGMENTS, 0, i / SEGMENTS, 1], i * 4);
      if (i < SEGMENTS) {
        const k = i * 2;
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
      this.points.push(new THREE.Vector3());
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uAlpha: { value: 1 },
        uFlow: { value: 1 },
        uLength: { value: 1 },
        uColor: { value: color(HEX.crimson) },
        uHot: { value: color(HEX.white) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uAlpha;
        uniform float uFlow;
        uniform float uLength;
        uniform vec3 uColor;
        uniform vec3 uHot;
        varying vec2 vUv;
        void main() {
          float across = smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.5, vUv.y);
          float core = pow(across, 3.0);
          float packets = pow(0.5 + 0.5 * sin(vUv.x * uLength * 1.4 - uTime * 5.0), 6.0);
          float body = mix(1.0, 0.7 + packets * 0.9, uFlow);
          vec3 col = uColor * across * 1.8 * body + uHot * core * 0.9;
          gl_FragColor = vec4(col * uAlpha, 1.0);
        }
      `,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;

    this.knotMat = new THREE.MeshBasicMaterial({ color: color(HEX.crimson).multiplyScalar(3) });
    this.knot = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), this.knotMat);
    this.knot.visible = false;
  }

  /**
   * @param a fixed end, b held or far end
   * @param alpha overall brightness 0..1 (0 hides the strand)
   * @param sway whether the strand moves (off for reduced motion)
   */
  update(a: THREE.Vector3, b: THREE.Vector3, camera: THREE.Camera, time: number, alpha: number, sway: boolean, showKnot: boolean): void {
    const visible = alpha > 0.01;
    this.mesh.visible = visible;
    this.knot.visible = visible && showKnot;
    if (!visible) return;

    const length = a.distanceTo(b);
    const sag = Math.min(1.3, length * 0.055);
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      const p = this.points[i].lerpVectors(a, b, t);
      const hang = Math.sin(t * Math.PI);
      p.y -= sag * hang;
      if (sway) {
        p.x += Math.sin(time * 1.3 + t * 5.0) * 0.06 * hang;
        p.y += Math.sin(time * 1.9 + t * 7.0) * 0.04 * hang;
      }
    }

    const camPos = camera.position;
    for (let i = 0; i <= SEGMENTS; i++) {
      const p = this.points[i];
      this.tangent.subVectors(this.points[Math.min(SEGMENTS, i + 1)], this.points[Math.max(0, i - 1)]);
      this.toCam.subVectors(camPos, p);
      this.side.crossVectors(this.tangent, this.toCam).normalize();
      // Keep a minimum apparent width in the distance so the strand never disappears.
      const width = Math.min(0.045, Math.max(0.006, this.toCam.length() * 0.006));
      this.side.multiplyScalar(width);
      this.positions.set([p.x - this.side.x, p.y - this.side.y, p.z - this.side.z, p.x + this.side.x, p.y + this.side.y, p.z + this.side.z], i * 6);
    }
    (this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uAlpha.value = alpha;
    this.material.uniforms.uFlow.value = sway ? 1 : 0;
    this.material.uniforms.uLength.value = length;
    this.knot.position.copy(b);
  }
}
