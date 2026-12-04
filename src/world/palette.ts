import * as THREE from 'three';

/**
 * The palette of the Canvas: white, soft shade, metal, and one red.
 * The red is a working accent chosen to sit near the owner's brand red; it is not an
 * official brand value and no logo or mark is used anywhere.
 */
export const HEX = {
  white: 0xffffff,
  /** Built surfaces: a white that still has somewhere to go when the sun hits it. */
  paper: 0xf1f2f4,
  /** The floor's faint joints, and etched plan lines. */
  etch: 0xb9c0ca,
  steel: 0xc3c9d1,
  graphite: 0x1d2530,
  red: 0xe5162b,
} as const;

export const color = (hex: number): THREE.Color => new THREE.Color(hex);

/** The white at the horizon, where floor and sky become the same thing (linear). */
export const HORIZON = new THREE.Color(0.985, 0.99, 1.0);
/** The top of the sky: the palest cool grey, so the white has depth. */
export const ZENITH = new THREE.Color(0.78, 0.84, 0.92);
/** Fog density. Far things do not get darker here; they get whiter. */
export const FOG_DENSITY = 0.0105;
