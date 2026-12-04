import * as THREE from 'three';
import { FOG_DENSITY, HEX, color } from './palette';

/**
 * One additive "energy" material for every glowing pathway in the city: floor conduits,
 * fin seams, sky arcs, hint paths. Each vertex carries `aReveal` (0..1); the pathway is lit
 * wherever aReveal is below `uProgress`, so a single number sweeps light along any shape.
 */
export interface EnergyOptions {
  color?: number;
  intensity?: number;
  /** Faint always-visible level, so dormant channels read as etched lines. */
  dormant?: number;
  dormantColor?: number;
  /** Soft falloff across the ribbon's width (for flat ribbons; off for tubes). */
  softEdge?: boolean;
  feather?: number;
  progress?: number;
}

const VERT = /* glsl */ `
  attribute float aReveal;
  varying vec2 vUv;
  varying float vReveal;
  varying float vDepth;
  void main() {
    vUv = uv;
    vReveal = aReveal;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uDormant;
  uniform float uIntensity;
  uniform float uFlow;
  uniform float uSoftEdge;
  uniform float uFeather;
  uniform float uFogDensity;
  uniform vec3 uColor;
  uniform vec3 uDormantColor;
  varying vec2 vUv;
  varying float vReveal;
  varying float vDepth;
  void main() {
    float p = uProgress * (1.0 + uFeather);
    float lit = 1.0 - smoothstep(p - uFeather, p, vReveal);
    // A brighter leading edge while the light is still travelling.
    float head = smoothstep(p - uFeather * 2.5, p - uFeather * 0.5, vReveal) * lit * step(uProgress, 0.999);
    // Packets of light moving along the pathway (uv.x is distance in metres).
    float packets = pow(0.5 + 0.5 * sin(vUv.x * 0.55 - uTime * 2.6), 8.0);
    float body = mix(0.85, 0.6 + packets * 1.3, uFlow);
    float edge = mix(1.0, smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.5, vUv.y), uSoftEdge);
    vec3 col = uDormantColor * uDormant + uColor * uIntensity * lit * (body + head * 2.5);
    float fog = exp(-uFogDensity * uFogDensity * vDepth * vDepth);
    gl_FragColor = vec4(col * edge * fog, 1.0);
  }
`;

export type EnergyMaterial = THREE.ShaderMaterial;

export function createEnergyMaterial(opts: EnergyOptions = {}): EnergyMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: opts.progress ?? 0 },
      uDormant: { value: opts.dormant ?? 0 },
      uIntensity: { value: opts.intensity ?? 1.6 },
      uFlow: { value: 1 },
      uSoftEdge: { value: opts.softEdge === false ? 0 : 1 },
      uFeather: { value: opts.feather ?? 0.04 },
      uFogDensity: { value: FOG_DENSITY },
      uColor: { value: color(opts.color ?? HEX.crimson) },
      uDormantColor: { value: color(opts.dormantColor ?? HEX.blue) },
    },
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * A flat ribbon following `points`. `side` is the direction of the ribbon's width
 * (e.g. computed per point for ground ribbons). uv.x is distance along in metres,
 * uv.y runs across the width; `reveal(i, fraction)` supplies aReveal per point.
 */
export function ribbonGeometry(
  points: THREE.Vector3[],
  width: number,
  side: (i: number, tangent: THREE.Vector3) => THREE.Vector3,
  reveal: (i: number, fraction: number) => number,
): THREE.BufferGeometry {
  const n = points.length;
  const positions = new Float32Array(n * 2 * 3);
  const uvs = new Float32Array(n * 2 * 2);
  const reveals = new Float32Array(n * 2);
  const indices: number[] = [];

  const lengths: number[] = [0];
  for (let i = 1; i < n; i++) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
  const total = lengths[n - 1] || 1;

  const tangent = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(n - 1, i + 1)];
    tangent.subVectors(b, a).normalize();
    const s = side(i, tangent).clone().normalize().multiplyScalar(width / 2);
    const p = points[i];
    positions.set([p.x - s.x, p.y - s.y, p.z - s.z, p.x + s.x, p.y + s.y, p.z + s.z], i * 6);
    uvs.set([lengths[i], 0, lengths[i], 1], i * 4);
    const r = reveal(i, lengths[i] / total);
    reveals[i * 2] = r;
    reveals[i * 2 + 1] = r;
    if (i < n - 1) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aReveal', new THREE.BufferAttribute(reveals, 1));
  geo.setIndex(indices);
  return geo;
}

const UP = new THREE.Vector3(0, 1, 0);

/** A ribbon lying flat on the ground at height `y`. */
export function groundRibbon(
  path: { x: number; z: number }[],
  width: number,
  y: number,
  reveal: (i: number, fraction: number, point: { x: number; z: number }) => number,
): THREE.BufferGeometry {
  const pts = path.map((p) => new THREE.Vector3(p.x, y, p.z));
  const side = new THREE.Vector3();
  return ribbonGeometry(
    pts,
    width,
    (_i, tangent) => side.crossVectors(tangent, UP),
    (i, f) => reveal(i, f, path[i]),
  );
}

/** A closed circle of ribbon on the ground. */
export function groundRing(radius: number, width: number, y: number, revealValue: number, segments = 128): THREE.BufferGeometry {
  const path: { x: number; z: number }[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    path.push({ x: Math.cos(a) * radius, z: Math.sin(a) * radius });
  }
  return groundRibbon(path, width, y, () => revealValue);
}

/** A thin tube along a curve, with uv.x in metres and aReveal from `reveal(fraction)`. */
export function tubeEnergyGeometry(
  curve: THREE.Curve<THREE.Vector3>,
  radius: number,
  reveal: (fraction: number) => number,
  tubularSegments = 48,
): THREE.BufferGeometry {
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, 5, false);
  const length = curve.getLength();
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  const reveals = new Float32Array(uv.count);
  for (let i = 0; i < uv.count; i++) {
    const f = uv.getX(i);
    reveals[i] = reveal(f);
    uv.setX(i, f * length);
  }
  geo.setAttribute('aReveal', new THREE.BufferAttribute(reveals, 1));
  return geo;
}
