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
