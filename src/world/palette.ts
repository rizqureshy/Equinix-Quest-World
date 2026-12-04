import * as THREE from 'three';

/**
 * Exploratory palette from the Design Bible. Not official brand standards.
 * Crimson means energy or connection in the world, never "right" or "wrong".
 */
export const HEX = {
  void: 0x0a101c,
  graphite: 0x202b3c,
  white: 0xe7ecf2,
  crimson: 0xdf4055,
  blue: 0x7dacc9,
  // Derived atmosphere tones.
  horizon: 0x22365a,
  fog: 0x17253f,
} as const;

export const color = (hex: number): THREE.Color => new THREE.Color(hex);

export const FOG_DENSITY = 0.0030;

/** The white of the Threshold, in linear light. Above 1 so it survives tone mapping as a clean white. */
export const BLANK = new THREE.Color(1.62, 1.64, 1.67);
/** How thick the air is in the Threshold: nothing beyond a few metres exists yet. */
export const BLANK_FOG_DENSITY = 0.09;

/**
 * Fog shared by every custom shader, so the whole world thickens and clears together.
 * World.update keeps these in step with the scene's own fog.
 */
export const ATMOSPHERE = {
  fogDensity: { value: FOG_DENSITY },
  fogColor: { value: new THREE.Color(HEX.fog) },
};
