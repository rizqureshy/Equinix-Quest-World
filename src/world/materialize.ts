import * as THREE from 'three';

/**
 * Materialization: the signature of this world. Things are not switched on; they arrive.
 *
 * A single front travels outward from an origin on the floor. Behind it, matter exists;
 * ahead of it, nothing does. At the front itself, surfaces are drawn in the accent red
 * before they settle to white. Running the front backwards unloads the same thing.
 *
 * One `Reveal` is shared by every material of a loadable program, so the whole program
 * arrives on one number.
 */
export interface Reveal {
  /** How far the front has travelled from the origin, in metres. */
  front: { value: number };
  origin: { value: THREE.Vector3 };
  /** Width of the red frontier, in metres. */
  band: { value: number };
  /** How much height delays arrival: 0 arrives column by column, 1 builds from the floor up. */
  height: { value: number };
  accent: { value: THREE.Color };
}

export function createReveal(accent: THREE.Color, band = 1.6, height = 0.6): Reveal {
  return {
    front: { value: 0 },
    origin: { value: new THREE.Vector3() },
    band: { value: band },
    height: { value: height },
    accent: { value: accent },
  };
}

const VERTEX_PARS = /* glsl */ `
  uniform float uMzFront;
  uniform vec3 uMzOrigin;
  uniform float uMzBand;
  varying vec3 vMzWorld;
  varying float vMzGrow;
`;

const VERTEX_MAIN = /* glsl */ `
  #ifdef USE_INSTANCING
    mat4 mzModel = modelMatrix * instanceMatrix;
  #else
    mat4 mzModel = modelMatrix;
  #endif
  #ifdef MZ_GROW
    // Each piece rises out of the floor as the front reaches the place where it stands.
    float mzReach = distance((mzModel * vec4(0.0, 0.0, 0.0, 1.0)).xz, uMzOrigin.xz);
    float mzGrow = clamp((uMzFront - mzReach) / uMzBand, 0.0, 1.0);
    mzGrow = mzGrow * mzGrow * (3.0 - 2.0 * mzGrow);
    transformed.y *= mzGrow;
    vMzGrow = mzGrow;
  #else
    vMzGrow = 1.0;
  #endif
  vMzWorld = (mzModel * vec4(transformed, 1.0)).xyz;
`;

const FRAGMENT_PARS = /* glsl */ `
  uniform float uMzFront;
  uniform vec3 uMzOrigin;
  uniform float uMzBand;
  uniform float uMzHeight;
  uniform vec3 uMzAccent;
  varying vec3 vMzWorld;
  varying float vMzGrow;
`;

const FRAGMENT_CLIP = /* glsl */ `
  #ifdef MZ_GROW
    if (vMzGrow < 0.004) discard;
    float mzEdge = 1.0 - vMzGrow;
  #else
    float mzAt = distance(vMzWorld.xz, uMzOrigin.xz) + vMzWorld.y * uMzHeight;
    if (mzAt > uMzFront) discard;
    float mzEdge = smoothstep(uMzFront - uMzBand, uMzFront, mzAt);
  #endif
`;

/**
 * Makes a built-in material (standard, physical, basic or depth) obey a Reveal.
 * With `grow`, the geometry must stand on its own base (y >= 0 in its own space):
 * it then rises from the floor instead of being uncovered.
 */
export function materializable<T extends THREE.Material>(
  material: T,
  reveal: Reveal,
  grow = false,
  /** Further shader changes for this material, applied after the reveal's own. Needs a unique `key`. */
  extend?: { key: string; apply(shader: THREE.WebGLProgramParametersWithUniforms): void },
): T {
  if (grow) material.defines = { ...material.defines, MZ_GROW: '' };
  material.customProgramCacheKey = () => `mz${grow ? 'g' : 'c'}${extend?.key ?? ''}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMzFront = reveal.front;
    shader.uniforms.uMzOrigin = reveal.origin;
    shader.uniforms.uMzBand = reveal.band;
    shader.uniforms.uMzHeight = reveal.height;
    shader.uniforms.uMzAccent = reveal.accent;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FRAGMENT_CLIP}`)
      // Drawn in red at the frontier, then it settles.
      .replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, uMzAccent, pow(mzEdge, 1.8) * 0.92);\n#include <opaque_fragment>`);
    extend?.apply(shader);
  };
  return material;
}

/** The matching shadow material, so a thing's shadow arrives with it and not before. */
export function revealDepthMaterial(reveal: Reveal, grow = false): THREE.MeshDepthMaterial {
  return materializable(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), reveal, grow);
}

/** Applies a Reveal to a mesh: its surface and its shadow. */
export function revealMesh<M extends THREE.Mesh>(mesh: M, reveal: Reveal, grow = false): M {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (const m of materials) materializable(m, reveal, grow);
  mesh.customDepthMaterial = revealDepthMaterial(reveal, grow);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
