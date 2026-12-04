import * as THREE from 'three';
import { smoothstep } from '../core/math';
import { LightStrand } from './LightStrand';
import { NexusPlaza, type PlazaLayout } from './NexusPlaza';
import { Sky } from './Sky';
import { Skyline } from './Skyline';
import { FOG_DENSITY, HEX } from './palette';

/** Length of the awakening, in seconds of timeline. Every visual below is a function of it. */
export const AWAKEN_DURATION = 10;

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

  constructor(layout: PlazaLayout) {
    this.scene.fog = new THREE.FogExp2(HEX.fog, FOG_DENSITY);
    this.plaza = new NexusPlaza(layout);
    this.skyline = new Skyline(this.plaza.ringCenter);
    this.scene.add(this.sky.group, this.skyline.group, this.plaza.group, this.strand.mesh, this.strand.knot);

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

  update(f: WorldFrame): void {
    const a = f.awaken;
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
    this.sky.update(f.time, this.drift, this.awakeLevel, warm, f.viewportHeight);
  }
}
