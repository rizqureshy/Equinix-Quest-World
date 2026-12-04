import * as THREE from 'three';
import { mulberry32, smoothstep } from '../core/math';
import type { Vec2 } from '../core/navigation';
import { FIN_ANGLES, FIN_RADIUS, RING_HEIGHT, finGeometry } from './NexusPlaza';
import { ATMOSPHERE, BLANK, HEX, color } from './palette';

/** A little wider than the plaza it lies over; the fog hides its edge. */
const FLOOR_RADIUS = 47;

const FLOOR_VERT = /* glsl */ `
  varying vec3 vWorld;
  varying float vDepth;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vec4 mv = viewMatrix * world;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const FLOOR_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uEdgeColor;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uReveal;
  uniform vec3 uShadow;
  varying vec3 vWorld;
  varying float vDepth;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float gridLine(vec2 p) {
    vec2 g = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(1e-5));
    return 1.0 - min(min(g.x, g.y), 1.0);
  }
  void main() {
    // The white burns away from the Nexus outward, along a ragged edge.
    float r = length(vWorld.xz);
    float ragged = noise(vWorld.xz * 0.3) * 5.0 + noise(vWorld.xz * 1.9) * 1.1;
    float edge = r + ragged - uReveal;
    if (edge < 0.0) discard;

    // A faint measured grid: enough to feel the ground and your own movement, nothing more.
    float minor = gridLine(vWorld.xz) * exp(-vDepth * 0.09);
    float major = gridLine(vWorld.xz / 5.0);
    vec3 col = uColor * (1.0 - max(minor * 0.17, major * 0.3));

    // A soft contact shadow under the floating model.
    float sd = length(vWorld.xz - uShadow.xy);
    col *= 1.0 - uShadow.z * 0.3 * smoothstep(1.5, 0.0, sd);

    float fog = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
    col = mix(col, uFogColor, fog);

    // The leading edge of the dissolve glows like an ember.
    float ember = smoothstep(1.1, 0.0, edge) * step(-4.0, uReveal);
    col = mix(col, uEdgeColor, ember * 0.9);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * The Threshold: the plain white space a player arrives in before the city has loaded.
 * A measured white floor, and a miniature of the whole city that Quinn shows them.
 *
 * It is the same scene as the city, not a separate level: the floor lies over the plaza
 * and dissolves outward when the world is loaded, so the arrival is one continuous shot.
 */
export class Threshold {
  readonly group = new THREE.Group();
  /** Where to look when attending to the miniature. */
  readonly modelTop: THREE.Vector3;

  private floor: THREE.Mesh;
  private floorMat: THREE.ShaderMaterial;
  private model = new THREE.Group();
  private modelSpin = new THREE.Group();
  private modelMats: THREE.Material[] = [];
  private marker = new THREE.Group();
  private highlighted = false;

  constructor(at: Vec2) {
    this.floorMat = new THREE.ShaderMaterial({
      vertexShader: FLOOR_VERT,
      fragmentShader: FLOOR_FRAG,
      uniforms: {
        uColor: { value: BLANK.clone().multiplyScalar(0.985) },
        uEdgeColor: { value: color(HEX.crimson).multiplyScalar(2.6) },
        uFogColor: ATMOSPHERE.fogColor,
        uFogDensity: ATMOSPHERE.fogDensity,
        uReveal: { value: -10 },
        uShadow: { value: new THREE.Vector3(at.x, at.z, 0) },
      },
    });
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(FLOOR_RADIUS, 64), this.floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = 0.06;
    this.group.add(this.floor);

    this.modelTop = new THREE.Vector3(at.x, 1.32, at.z);
    this.model.position.set(at.x, 1.0, at.z);
    this.model.add(this.modelSpin);
    this.buildModel();
    this.group.add(this.model);

    // Shape-based marker, drawn dark so it reads on white.
    const markMat = new THREE.MeshBasicMaterial({ color: HEX.void, fog: false });
    const diamond = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 6, 4), markMat);
    const small = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.01, 6, 4), markMat);
    this.marker.add(diamond, small);
    this.marker.position.set(at.x, 2.05, at.z);
    this.marker.visible = false;
    this.group.add(this.marker);
  }

  /** The whole city in small: the plaza, the three fins and ring, and a ring of towers. */
  private buildModel(): void {
    const S = 0.0075;
    const dark = new THREE.MeshStandardMaterial({ color: 0x1c2534, roughness: 0.48, metalness: 0.45 });
    const pale = new THREE.MeshStandardMaterial({ color: 0x8793a6, roughness: 0.4, metalness: 0.35 });
    const glow = new THREE.MeshBasicMaterial({ color: color(HEX.crimson).multiplyScalar(1.15), fog: false });
    this.modelMats.push(dark, pale, glow);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.6, 0.03, 72), dark);
    base.position.y = -0.015;
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(38 * S, 38 * S, 0.012, 64), pale);
    plaza.position.y = 0.006;
    this.modelSpin.add(base, plaza);

    const fin = finGeometry();
    for (const a of FIN_ANGLES) {
      const mesh = new THREE.Mesh(fin, pale);
      mesh.scale.setScalar(S);
      mesh.position.set(Math.cos(a) * FIN_RADIUS * S, 0.012, Math.sin(a) * FIN_RADIUS * S);
      mesh.rotation.y = Math.PI / 2 - a;
      this.modelSpin.add(mesh);
    }
    // The one touch of colour in the white: the ring, as it could be.
    const ring = new THREE.Mesh(new THREE.TorusGeometry(7.6 * S, 0.0055, 8, 48), glow);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = RING_HEIGHT * S + 0.012;
    this.modelSpin.add(ring);

    const rand = mulberry32(21);
    const COUNT = 54;
    const towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), dark, COUNT);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < COUNT; i++) {
      const a = rand() * Math.PI * 2;
      const r = 0.36 + Math.pow(rand(), 0.8) * 0.26;
      const h = 0.03 + Math.pow(rand(), 2.2) * 0.3;
      const w = 0.018 + rand() * 0.03;
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rand() * Math.PI);
      m.compose(new THREE.Vector3(Math.cos(a) * r, h / 2, Math.sin(a) * r), q, new THREE.Vector3(w, h, w * (0.7 + rand() * 0.6)));
      towers.setMatrixAt(i, m);
    }
    towers.instanceMatrix.needsUpdate = true;
    this.modelSpin.add(towers);
    for (const mat of this.modelMats) mat.transparent = true;
  }

  setHighlight(on: boolean): void {
    this.highlighted = on;
  }

  /**
   * @param blank 0..1 how much of the world is still unloaded
   * @param reveal radius in metres already burned away from the Nexus outward
   * @param presence 0..1 the miniature has materialised
   * @param grow 0..1 the miniature swells and fades as the player steps into it
   */
  update(time: number, drift: number, flow: boolean, blank: number, reveal: number, presence: number, grow: number): void {
    const active = blank > 0.001 || reveal < FLOOR_RADIUS + 8;
    this.group.visible = active;
    if (!active) return;
    this.floorMat.uniforms.uReveal.value = reveal;

    const shown = presence * (1 - grow);
    this.model.visible = shown > 0.004;
    this.marker.visible = this.highlighted && this.model.visible && grow === 0;
    (this.floorMat.uniforms.uShadow.value as THREE.Vector3).z = shown;
    if (!this.model.visible) return;
    const rise = smoothstep(0, 1, presence);
    this.model.scale.setScalar((0.25 + 0.75 * rise) * (1 + grow * 2.4));
    this.model.position.y = 1.0 - (1 - rise) * 0.35 + (flow ? Math.sin(time * 0.8) * 0.012 : 0);
    this.modelSpin.rotation.y = drift * 0.12;
    for (const mat of this.modelMats) mat.opacity = Math.min(1, shown * 1.4);
    if (this.marker.visible) {
      this.marker.rotation.y = drift * 1.2;
      this.marker.position.y = 2.05 + (flow ? Math.sin(time * 2) * 0.04 : 0);
    }
  }
}
