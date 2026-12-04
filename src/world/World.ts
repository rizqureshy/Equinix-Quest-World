import * as THREE from 'three';
import { smoothstep } from '../core/math';
import { LightStrand } from './LightStrand';
import type { Vec2 } from '../core/navigation';
import { NexusPlaza, type PlazaLayout } from './NexusPlaza';
import { PlanarReflection } from './PlanarReflection';
import { Sky } from './Sky';
import { Skyline } from './Skyline';
import { Threshold } from './Threshold';
import { ATMOSPHERE, BLANK, FOG_DENSITY, HEX, color } from './palette';

/** Length of the awakening, in seconds of timeline. Every visual below is a function of it. */
export const AWAKEN_DURATION = 10;

export interface WorldLayout extends PlazaLayout {
  /** Where the miniature city floats in the Threshold. */
  model: Vec2;
}

/** What the quest tells the world each frame. */
export interface WorldFrame {
  time: number;
  dt: number;
  reducedMotion: boolean;
  /** Position on the awakening timeline, 0..AWAKEN_DURATION. Reversible. */
  awaken: number;
  /** 0..1: the thread is in the player's hand. */
  carrying: number;
  viewportHeight: number;
  /** 0..1: how much of the world is still the unloaded white of the Threshold. Default 0. */
  blank?: number;
  /** Fog density for this frame. Defaults to the city's ordinary clear air. */
  fogDensity?: number;
  /** Metres of the white floor already burned away, from the Nexus outward. */
  floorReveal?: number;
  /** 0..1: the miniature city is present in the Threshold. */
  model?: number;
  /** 0..1: the miniature swells and fades as the player steps into it. */
  modelGrow?: number;
}

/**
 * The persistent shell: sky, skyline, the Nexus plaza and the lights.
 * It owns no game rules. A quest drives it with a WorldFrame and reads back anchor points.
 */
export class World {
  readonly scene = new THREE.Scene();
  readonly plaza: NexusPlaza;
  readonly sky = new Sky();
  readonly skyline: Skyline;
  readonly strand = new LightStrand();
  private drift = 0;
  /** How awake the city is, 0..1. Read by audio and the companion. */
  awakeLevel = 0;
  /** How much of the world is still unloaded white, 0..1. Read by audio, the companion and the renderer. */
  blank = 0;
  readonly threshold: Threshold;
  private fog: THREE.FogExp2;
  private readonly fogBase = color(HEX.fog);
  private highlighted: string | null = null;
  private reflection = new PlanarReflection();

  constructor(layout: WorldLayout) {
    this.fog = new THREE.FogExp2(HEX.fog, FOG_DENSITY);
    this.scene.fog = this.fog;
    this.plaza = new NexusPlaza(layout);
    this.skyline = new Skyline(this.plaza.ringCenter);
    this.threshold = new Threshold(layout.model);
    this.scene.add(
      this.sky.group,
      this.skyline.group,
      this.plaza.group,
      this.threshold.group,
      this.strand.mesh,
      this.strand.knot,
    );

    // Cold, quiet light: a pale key from high on one side and a dim sky fill.
    this.scene.add(new THREE.HemisphereLight(0x9bb8d8, 0x0a101c, 0.75));
    const key = new THREE.DirectionalLight(0xd4e2f5, 1.9);
    key.position.set(-40, 80, 30);
    this.scene.add(key);
  }

  attachEnvironment(renderer: THREE.WebGLRenderer): void {
    this.scene.environment = this.sky.createEnvironment(renderer);
    this.scene.environmentIntensity = 1.0;
  }

  /** Fraction of screen resolution for the floor's mirror image; 0 turns reflections off. */
  setReflectionScale(scale: number): void {
    this.reflection.scale = scale;
    if (scale <= 0) this.plaza.setReflection(null, null, 0);
  }

  /** Renders the floor's mirror image for this frame. Call after update and before the main render. */
  renderReflection(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void {
    // Nothing to reflect in while the plaza is still under the white of the Threshold.
    if (!this.plaza.group.visible || this.blank > 0.98) {
      this.plaza.setReflection(null, null, 0);
      return;
    }
    const drawn = this.reflection.render(renderer, this.scene, camera, [this.plaza.floor, this.threshold.group]);
    if (drawn) this.plaza.setReflection(this.reflection.target.texture, this.reflection.textureMatrix, 1 - this.blank);
    else this.plaza.setReflection(null, null, 0);
  }

  /** Shows a beacon over one entity, in the city or in the Threshold, or clears it with null. */
  setHighlight(id: string | null): void {
    this.highlighted = id;
    this.plaza.setHighlight(id);
    this.threshold.setHighlight(id === 'model');
  }

  get highlight(): string | null {
    return this.plaza.highlight ?? (this.highlighted === 'model' ? 'model' : null);
  }

  update(f: WorldFrame): void {
    const a = f.awaken;
    const blank = f.blank ?? 0;
    this.blank = blank;

    // Atmosphere: one fog for the scene and for every custom shader.
    const density = f.fogDensity ?? FOG_DENSITY;
    this.fog.density = density;
    this.fog.color.copy(this.fogBase).lerp(BLANK, blank);
    ATMOSPHERE.fogDensity.value = density;
    ATMOSPHERE.fogColor.value.copy(this.fog.color);
    // While nothing is loaded there is nothing to draw: the city simply is not there yet.
    const loaded = blank < 0.999;
    this.plaza.group.visible = loaded;
    this.skyline.group.visible = loaded;
    this.skyline.setBlank(blank);

    const flow = !f.reducedMotion;
    if (flow) this.drift += f.dt * (1 + smoothstep(3, 9, a) * 1.5);

    // The awakening, as a set of overlapping beats along one timeline.
    const conduit = smoothstep(0, 1.3, a);
    const network = smoothstep(1.0, 4.6, a);
    const fins = smoothstep(1.3, 3.4, a);
    const ring = smoothstep(2.8, 4.2, a);
    const arcs = smoothstep(3.7, 8.2, a);
    const cityRadius = smoothstep(3.9, 9.4, a) * 950;
    const warm = smoothstep(3.2, 9.5, a);
    const bridge = smoothstep(6.0, 9.6, a);
    this.awakeLevel = smoothstep(0.6, 8.0, a);

    this.plaza.update(
      {
        time: f.time,
        drift: this.drift,
        flow,
        conduit,
        network,
        fins,
        ring,
        bridge,
        anchorInvite: f.carrying * (1 - conduit),
        keystoneCharge: Math.max(f.carrying, conduit),
      },
      f.dt,
    );
    this.skyline.update(f.time, this.drift, arcs, cityRadius, bridge, flow);
    this.sky.update(f.time, this.drift, this.awakeLevel, warm, f.viewportHeight, blank);
    this.threshold.update(f.time, this.drift, flow, blank, f.floorReveal ?? 999, f.model ?? 0, f.modelGrow ?? 0);
  }
}
