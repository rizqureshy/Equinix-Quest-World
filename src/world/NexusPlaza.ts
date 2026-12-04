import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lerp } from '../core/math';
import type { Circle, Vec2 } from '../core/navigation';
import { createEnergyMaterial, groundRibbon, groundRing, ribbonGeometry, type EnergyMaterial } from './energy';
import { assetUrl } from './assets';
import { HEX, color } from './palette';

export interface PlazaLayout {
  plazaRadius: number;
  keystone: Vec2;
  anchor: Vec2;
  gateway: Vec2;
}

/** Everything the plaza needs to draw one frame. All values are 0..1 unless noted. */
export interface PlazaFrame {
  time: number;
  /** Accumulated motion time; frozen when reduced motion is on. */
  drift: number;
  flow: boolean;
  /** Light travelling along the conduit from keystone to anchor. */
  conduit: number;
  /** The wave lighting the floor network outward from the Nexus. */
  network: number;
  fins: number;
  ring: number;
  bridge: number;
  /** How strongly the anchor invites a connection (while the thread is carried). */
  anchorInvite: number;
  /** How alive the keystone is: faint when idle, bright when its thread is in use. */
  keystoneCharge: number;
}

export const FIN_HEIGHT = 52;
export const FIN_RADIUS = 13;
export const FIN_ANGLES = [30, 150, 270].map((d) => (d * Math.PI) / 180);
export const RING_HEIGHT = 21;
/** Height of the crystal that floats above the Keystone, where its thread begins. */
const KEYSTONE_TOP = 2.55;
/**
 * Where the sculpted Keystone may be found, in order of preference. The second is the same
 * model as glTF JSON, for hosts that will not serve binary .glb files.
 */
const KEYSTONE_SOURCES = ['models/keystone.glb', 'models/keystone.gltf.json'];

const finWidth = (t: number): number => lerp(5.4, 0.6, Math.pow(t, 0.85));
const finDepth = (t: number): number => lerp(2.6, 0.45, t);
const finLean = (t: number): number => Math.pow(t, 1.5) * 8.2;

/** A tall blade that tapers and leans inward: three of these almost meet above the plaza. */
export function finGeometry(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1, 1, 28, 1);
  g.translate(0, 0.5, 0);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i);
    pos.setXYZ(i, pos.getX(i) * finWidth(t), t * FIN_HEIGHT, pos.getZ(i) * finDepth(t) - finLean(t));
  }
  g.computeVertexNormals();
  return g;
}

function floorTexture(): THREE.Texture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0, '#3a4960');
  grad.addColorStop(0.55, '#2a3649');
  grad.addColorStop(1, '#1a2333');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  // Fine concentric seams and radial panel joints, kept very low in contrast.
  ctx.strokeStyle = 'rgba(8, 12, 20, 0.32)';
  ctx.lineWidth = 1.5;
  for (let r = 40; r < c; r += 34) {
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const inner = i % 4 === 0 ? 70 : i % 2 === 0 ? 210 : 350;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * inner, c + Math.sin(a) * inner);
    ctx.lineTo(c + Math.cos(a) * c, c + Math.sin(a) * c);
    ctx.stroke();
  }
  // Speckle so the surface does not read as flat colour.
  for (let i = 0; i < 9000; i++) {
    const v = Math.random();
    ctx.fillStyle = v > 0.5 ? 'rgba(231,236,242,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function glowTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

interface Marker {
  group: THREE.Group;
  baseY: number;
}

/**
 * The arrival plaza and the Nexus: the one place the player can walk in this milestone.
 * Built entirely from procedural geometry. Its look each frame is a pure function of PlazaFrame.
 */
export class NexusPlaza {
  readonly group = new THREE.Group();
  readonly obstacles: Circle[] = [];
  readonly keystoneTop: THREE.Vector3;
  readonly anchorTop: THREE.Vector3;
  readonly ringCenter = new THREE.Vector3(0, RING_HEIGHT, 0);

  private networkMat: EnergyMaterial;
  private conduitMat: EnergyMaterial;
  private seamMat: EnergyMaterial;
  private railMat: EnergyMaterial;
  private pathMat: EnergyMaterial;
  private pathMesh: THREE.Mesh | null = null;
  private pathAge = 0;

  private ringOuter = new THREE.Group();
  private ringInner = new THREE.Group();
  private ringBandMat: THREE.MeshBasicMaterial;
  private heart: THREE.Sprite;
  private beamMat: THREE.MeshBasicMaterial;
  private wellMat: THREE.MeshBasicMaterial;
  private ringLight: THREE.PointLight;
  private daisLight: THREE.PointLight;

  private crystal: THREE.Mesh;
  private crystalMat: THREE.MeshStandardMaterial;
  private keystoneLight: THREE.PointLight;
  private keystoneBeamMat: THREE.MeshBasicMaterial;

  private anchorGemMat: THREE.MeshBasicMaterial;
  private anchorRing: THREE.Mesh;

  private bridgeSegments: THREE.Mesh[] = [];
  private markers = new Map<string, Marker>();
  private highlighted: string | null = null;

  private readonly crimson = color(HEX.crimson);
  private readonly cool = color(HEX.blue);
  /** The floor mesh: hidden while its own reflection is being rendered. */
  readonly floor: THREE.Mesh;
  private floorMat: THREE.MeshStandardMaterial;
  private floorUniforms = {
    tReflection: { value: null as THREE.Texture | null },
    uReflMatrix: { value: new THREE.Matrix4() },
    uReflStrength: { value: 0 },
  };

  constructor(layout: PlazaLayout) {
    const graphite = new THREE.MeshStandardMaterial({ color: HEX.graphite, roughness: 0.55, metalness: 0.5 });
    const pale = new THREE.MeshStandardMaterial({ color: HEX.white, roughness: 0.42, metalness: 0.3 });
    const R = layout.plazaRadius;

    // --- Floor ---------------------------------------------------------------
    this.floorMat = new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.6, metalness: 0.45 });
    this.installFloorReflection(this.floorMat);
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(R, 96), this.floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.group.add(this.floor);
    this.loadPaving();

    const slab = new THREE.Mesh(new THREE.CylinderGeometry(R, R - 6, 5, 96, 1, true), graphite);
    slab.position.y = -2.5;
    this.group.add(slab);

    // The edge is always softly lit so the limit of the plaza is readable.
    const rimMat = createEnergyMaterial({ dormant: 0.55, dormantColor: HEX.blue, intensity: 0 });
    this.group.add(new THREE.Mesh(groundRing(R - 0.5, 0.28, 0.02, 0), rimMat));

    // --- Floor network: rings and spokes that carry the waking wave ----------
    this.networkMat = createEnergyMaterial({ dormant: 0.05, intensity: 1.15, feather: 0.06 });
    for (const r of [8.5, 15, 22, 29.5]) {
      this.group.add(new THREE.Mesh(groundRing(r, 0.16, 0.02, r / R), this.networkMat));
    }
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * Math.PI * 2;
      const path: Vec2[] = [];
      for (let s = 0; s <= 12; s++) {
        const r = lerp(6.2, R - 1.2, s / 12);
        path.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
      }
      const geo = groundRibbon(path, 0.12, 0.02, (_i, _f, p) => Math.hypot(p.x, p.z) / R);
      this.group.add(new THREE.Mesh(geo, this.networkMat));
    }

    // --- The conduit between keystone and anchor ------------------------------
    this.conduitMat = createEnergyMaterial({ dormant: 0.11, intensity: 1.9, feather: 0.05 });
    const conduitPath: Vec2[] = [];
    for (let s = 0; s <= 24; s++) {
      conduitPath.push({
        x: lerp(layout.keystone.x, layout.anchor.x, s / 24),
        z: lerp(layout.keystone.z, layout.anchor.z, s / 24),
      });
    }
    this.group.add(new THREE.Mesh(groundRibbon(conduitPath, 0.34, 0.025, (_i, f) => f), this.conduitMat));

    // --- Dais ----------------------------------------------------------------
    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.8, 0.45, 72), graphite);
    tier1.position.y = 0.225;
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.9, 0.4, 72), graphite);
    tier2.position.y = 0.65;
    this.group.add(tier1, tier2);
    this.obstacles.push({ x: 0, z: 0, r: 5.6 });

    this.wellMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const well = new THREE.Mesh(new THREE.CircleGeometry(2.5, 48), this.wellMat);
    well.rotation.x = -Math.PI / 2;
    well.position.y = 0.86;
    this.group.add(well);

    this.beamMat = new THREE.MeshBasicMaterial({
      color: this.crimson,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.1, RING_HEIGHT - 0.9, 24, 1, true), this.beamMat);
    beam.position.y = (RING_HEIGHT + 0.9) / 2;
    this.group.add(beam);

    // --- Fins ----------------------------------------------------------------
    const finGeo = finGeometry();
    this.seamMat = createEnergyMaterial({ dormant: 0.0, intensity: 2.2, feather: 0.05 });
    const seamPoints: THREE.Vector3[] = [];
    for (let s = 0; s <= 40; s++) {
      const t = lerp(0.015, 0.985, s / 40);
      seamPoints.push(new THREE.Vector3(0, t * FIN_HEIGHT, -finDepth(t) / 2 - finLean(t) - 0.04));
    }
    const xAxis = new THREE.Vector3(1, 0, 0);
    const seamGeo = ribbonGeometry(
      seamPoints,
      0.3,
      () => xAxis,
      (_i, f) => f,
    );
    for (const a of FIN_ANGLES) {
      const fin = new THREE.Group();
      fin.position.set(Math.cos(a) * FIN_RADIUS, 0, Math.sin(a) * FIN_RADIUS);
      fin.rotation.y = Math.PI / 2 - a;
      fin.add(new THREE.Mesh(finGeo, pale), new THREE.Mesh(seamGeo, this.seamMat));
      this.group.add(fin);
      this.obstacles.push({ x: fin.position.x, z: fin.position.z, r: 2.7 });
    }

    // --- The ring ------------------------------------------------------------
    const outer = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.42, 14, 96), pale);
    outer.rotation.x = Math.PI / 2;
    this.ringBandMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(7.1, 0.1, 8, 96), this.ringBandMat);
    band.rotation.x = Math.PI / 2;
    this.ringOuter.add(outer, band);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.17, 10, 80), pale);
    inner.rotation.x = Math.PI / 2;
    const innerBand = new THREE.Mesh(new THREE.TorusGeometry(5.26, 0.06, 8, 80), this.ringBandMat);
    innerBand.rotation.x = Math.PI / 2;
    this.ringInner.add(inner, innerBand);
    this.ringOuter.position.copy(this.ringCenter);
    this.ringInner.position.copy(this.ringCenter);
    this.group.add(this.ringOuter, this.ringInner);

    const glow = glowTexture();
    this.heart = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glow,
        color: this.crimson,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
      }),
    );
    this.heart.position.copy(this.ringCenter);
    this.group.add(this.heart);

    this.ringLight = new THREE.PointLight(HEX.crimson, 0, 0, 2);
    this.ringLight.position.copy(this.ringCenter);
    this.daisLight = new THREE.PointLight(HEX.crimson, 0, 40, 2);
    this.daisLight.position.set(0, 3, 0);
    this.group.add(this.ringLight, this.daisLight);

    // --- Anchor: where a thread can be connected to the Nexus ----------------
    const ax = layout.anchor.x;
    const az = layout.anchor.z;
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.62, 1.05, 6), graphite);
    plinth.position.set(ax, 0.525, az);
    this.anchorRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 10, 40), pale);
    this.anchorRing.position.set(ax, 1.36, az);
    this.anchorRing.rotation.x = -0.6;
    this.anchorGemMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), this.anchorGemMat);
    gem.position.copy(this.anchorRing.position);
    this.group.add(plinth, this.anchorRing, gem);
    this.anchorTop = this.anchorRing.position.clone();
    this.obstacles.push({ x: ax, z: az, r: 0.7 });

    // --- Keystone: a small split monument holding a faint thread -------------
    const kx = layout.keystone.x;
    const kz = layout.keystone.z;
    const keystone = new THREE.Group();
    keystone.position.set(kx, 0, kz);
    keystone.rotation.y = Math.atan2(-kx, -kz);
    // Procedural stand-in: two blades with a gap between. Replaced by the sculpted model once it loads.
    const standIn = new THREE.Group();
    for (const side of [-1, 1]) {
      const half = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.0, 0.6), side < 0 ? graphite : pale);
      half.position.set(side * 0.34, 1.0, 0);
      standIn.add(half);
    }
    keystone.add(standIn);
    this.loadKeystone(keystone, standIn);
    this.crystalMat = new THREE.MeshStandardMaterial({
      color: HEX.white,
      roughness: 0.25,
      metalness: 0.2,
      emissive: HEX.crimson,
      emissiveIntensity: 0.4,
      flatShading: true,
    });
    this.crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), this.crystalMat);
    this.crystal.position.y = KEYSTONE_TOP;
    this.crystal.scale.y = 1.35;
    keystone.add(this.crystal);
    this.keystoneLight = new THREE.PointLight(HEX.crimson, 1, 12, 2);
    this.keystoneLight.position.set(0, KEYSTONE_TOP, 0.5);
    keystone.add(this.keystoneLight);
    this.keystoneBeamMat = new THREE.MeshBasicMaterial({
      color: this.crimson,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const kBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.02, 16, 8, 1, true), this.keystoneBeamMat);
    kBeam.position.y = KEYSTONE_TOP + 8.2;
    keystone.add(kBeam);
    this.group.add(keystone);
    this.keystoneTop = new THREE.Vector3(kx, KEYSTONE_TOP, kz);
    this.obstacles.push({ x: kx, z: kz, r: 0.95 });

    // --- Gateway and the unfinished bridge to the district -------------------
    const gx = R - 0.6;
    for (const side of [-1, 1]) {
      const pylonGeo = new THREE.BoxGeometry(1, 1, 1, 1, 10, 1);
      pylonGeo.translate(0, 0.5, 0);
      const pp = pylonGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pp.count; i++) {
        const t = pp.getY(i);
        const taper = lerp(1, 0.22, t);
        pp.setXYZ(i, pp.getX(i) * 0.9 * taper, t * 12, pp.getZ(i) * 0.9 * taper - side * t * t * 1.6);
      }
      pylonGeo.computeVertexNormals();
      const pylon = new THREE.Mesh(pylonGeo, pale);
      pylon.position.set(gx, 0, side * 3.5);
      this.group.add(pylon);
      this.obstacles.push({ x: gx, z: side * 3.5, r: 0.7 });
    }
    for (let i = 0; i < 9; i++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(5.3, 0.3, 5.6),
        new THREE.MeshStandardMaterial({ color: HEX.white, roughness: 0.5, metalness: 0.3, transparent: true, opacity: 0 }),
      );
      seg.position.set(R + 3.4 + i * 6.3, -0.16, 0);
      this.bridgeSegments.push(seg);
      this.group.add(seg);
    }
    this.railMat = createEnergyMaterial({ dormant: 0, intensity: 1.6, feather: 0.2 });
    for (const side of [-1, 1]) {
      const rail: Vec2[] = [];
      for (let s = 0; s <= 20; s++) rail.push({ x: lerp(R - 1, R + 56, s / 20), z: side * 2.6 });
      this.group.add(new THREE.Mesh(groundRibbon(rail, 0.14, 0.03, (_i, f) => f), this.railMat));
    }

    // --- Markers: shape-based beacons for anything Quinn points out ----------
    this.pathMat = createEnergyMaterial({ color: HEX.blue, intensity: 1.4, feather: 0.08 });
    this.addMarker('keystone', kx, KEYSTONE_TOP + 1.0, kz);
    this.addMarker('anchor', ax, 2.5, az);
    this.addMarker('gateway', layout.gateway.x + 1.2, 3.2, layout.gateway.z);
  }

  /**
   * The sculpted Keystone: a generated model (see public/assets/manifest.json). If it cannot
   * be loaded the procedural stand-in simply stays.
   */
  private loadKeystone(parent: THREE.Group, standIn: THREE.Object3D, sources = KEYSTONE_SOURCES): void {
    const [source, ...others] = sources;
    if (!source) return; // Offline or missing everywhere: the stand-in stays.
    new GLTFLoader().load(
      assetUrl(source),
      (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const scale = 2.25 / (box.max.y - box.min.y);
        model.scale.setScalar(scale);
        model.position.y = -box.min.y * scale - 0.02;
        model.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mat = mesh.material as THREE.MeshStandardMaterial;
          mat.side = THREE.FrontSide;
          mat.envMapIntensity = 0.9;
        });
        parent.remove(standIn);
        parent.add(model);
      },
      undefined,
      () => this.loadKeystone(parent, standIn, others),
    );
  }

  /** The generated paving texture: tone, joints and wear for the floor. Falls back to the drawn one. */
  private loadPaving(): void {
    new THREE.TextureLoader().load(
      assetUrl('textures/plaza-floor.webp'),
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        this.floorMat.map?.dispose();
        this.floorMat.map = tex;
        this.floorMat.bumpMap = tex;
        this.floorMat.bumpScale = 1.4;
        // The image is neutral grey; tint it to the graphite-blue of the palette.
        this.floorMat.color.setRGB(0.46, 0.7, 1.25);
        this.floorMat.needsUpdate = true;
      },
      undefined,
      () => {
        // Keep the drawn texture.
      },
    );
  }

  /** Adds a planar reflection to the standard floor material: fresnel-weighted, blurred by roughness. */
  private installFloorReflection(mat: THREE.MeshStandardMaterial): void {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.floorUniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 uReflMatrix;\nvarying vec4 vReflUv;\nvarying vec3 vFloorWorld;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvec4 floorWorld = modelMatrix * vec4(transformed, 1.0);\nvFloorWorld = floorWorld.xyz;\nvReflUv = uReflMatrix * floorWorld;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          /* glsl */ `#include <common>
          uniform sampler2D tReflection;
          uniform float uReflStrength;
          varying vec4 vReflUv;
          varying vec3 vFloorWorld;
          float floorHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float floorNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(floorHash(i), floorHash(i + vec2(1.0, 0.0)), f.x), mix(floorHash(i + vec2(0.0, 1.0)), floorHash(i + vec2(1.0, 1.0)), f.x), f.y);
          }`,
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
          if (uReflStrength > 0.0) {
            // Polish varies slab to slab (from the paving's own tone) and with fine wear.
            float tone = dot(diffuseColor.rgb, vec3(0.3333));
            float wear = floorNoise(vFloorWorld.xz * 0.8) * 0.6 + floorNoise(vFloorWorld.xz * 6.0) * 0.4;
            float gloss = clamp(0.62 + (wear - 0.5) * 0.5 + tone * 2.0, 0.2, 1.0);
            vec2 ruv = vReflUv.xy / vReflUv.w + (normal.xy - nonPerturbedNormal.xy) * 0.35;
            vec3 mirror = textureLod(tReflection, ruv, (1.0 - gloss) * 4.5 + 0.6).rgb;
            float facing = saturate(dot(normalize(vViewPosition), nonPerturbedNormal));
            float fresnel = 0.08 + 0.92 * pow(1.0 - facing, 4.0);
            outgoingLight += mirror * fresnel * gloss * uReflStrength;
          }
          #include <opaque_fragment>`,
        );
    };
  }

  /**
   * Hands the floor this frame's mirror image. Strength 0 switches the effect off
   * (low quality, or when no reflection was rendered).
   */
  setReflection(texture: THREE.Texture | null, matrix: THREE.Matrix4 | null, strength: number): void {
    this.floorUniforms.tReflection.value = texture;
    if (matrix) this.floorUniforms.uReflMatrix.value.copy(matrix);
    this.floorUniforms.uReflStrength.value = texture ? strength : 0;
    this.floorMat.envMapIntensity = texture && strength > 0 ? 0.35 : 1;
  }

  private addMarker(id: string, x: number, y: number, z: number): void {
    const mat = new THREE.MeshBasicMaterial({ color: color(HEX.white).multiplyScalar(1.4) });
    const group = new THREE.Group();
    // A four-segment torus is a diamond outline: recognisable by shape, not by colour.
    const diamond = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.022, 6, 4), mat);
    const small = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 6, 4), mat);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 26, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: this.cool,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    pillar.position.y = 13.6;
    group.add(diamond, small, pillar);
    group.position.set(x, y, z);
    group.visible = false;
    this.group.add(group);
    this.markers.set(id, { group, baseY: y });
  }

  /** Shows a beacon over one entity, or clears it with null. */
  setHighlight(id: string | null): void {
    this.highlighted = id && this.markers.has(id) ? id : null;
    for (const [key, marker] of this.markers) marker.group.visible = key === this.highlighted;
  }

  get highlight(): string | null {
    return this.highlighted;
  }

  /** Draws a temporary guiding line across the floor. */
  showPath(from: Vec2, to: Vec2): void {
    this.clearPath();
    const path: Vec2[] = [];
    for (let s = 0; s <= 24; s++) path.push({ x: lerp(from.x, to.x, s / 24), z: lerp(from.z, to.z, s / 24) });
    this.pathMesh = new THREE.Mesh(groundRibbon(path, 0.3, 0.04, (_i, f) => f), this.pathMat);
    this.pathAge = 0;
    this.group.add(this.pathMesh);
  }

  clearPath(): void {
    if (!this.pathMesh) return;
    this.group.remove(this.pathMesh);
    this.pathMesh.geometry.dispose();
    this.pathMesh = null;
  }

  get hasPath(): boolean {
    return this.pathMesh !== null;
  }

  update(f: PlazaFrame, dt: number): void {
    const flow = f.flow ? 1 : 0;
    for (const mat of [this.networkMat, this.conduitMat, this.seamMat, this.railMat, this.pathMat]) {
      mat.uniforms.uTime.value = f.time;
      mat.uniforms.uFlow.value = flow;
    }
    this.networkMat.uniforms.uProgress.value = f.network;
    this.conduitMat.uniforms.uProgress.value = f.conduit;
    this.seamMat.uniforms.uProgress.value = f.fins;
    this.railMat.uniforms.uProgress.value = f.bridge * 0.9;

    // Ring: slumped and still when dormant; level and turning when awake.
    const ring = f.ring;
    this.ringOuter.rotation.set(lerp(0.52, 0.13, ring), f.drift * 0.07 * ring, lerp(0.2, 0.04, ring));
    this.ringInner.rotation.set(lerp(-0.7, -0.24, ring), -f.drift * 0.11 * ring, lerp(-0.35, 0.1, ring));
    const breathe = f.flow ? 0.9 + 0.1 * Math.sin(f.time * 1.1) : 1;
    this.ringBandMat.color.copy(this.crimson).multiplyScalar(ring * 2.4 * breathe);
    this.wellMat.color.copy(this.crimson).multiplyScalar(ring * 1.2 * breathe);
    this.beamMat.opacity = ring * 0.05;
    (this.heart.material as THREE.SpriteMaterial).opacity = ring * 0.4 * breathe;
    this.heart.scale.setScalar(lerp(3, 8, ring));
    this.ringLight.intensity = ring * 420;
    this.daisLight.intensity = ring * 30;

    // Keystone: barely alive when idle.
    const hum = f.flow ? 0.65 + 0.35 * Math.sin(f.time * 1.7) * Math.sin(f.time * 0.43) : 0.8;
    const charge = f.keystoneCharge;
    this.crystalMat.emissiveIntensity = lerp(0.35 + hum * 0.5, 3.2, charge);
    this.keystoneLight.intensity = lerp(1.2 + hum * 1.6, 9, charge);
    this.keystoneBeamMat.opacity = lerp(0.05 + hum * 0.08, 0.3, charge);
    this.crystal.rotation.y = f.drift * lerp(0.25, 1.1, charge);
    this.crystal.position.y = KEYSTONE_TOP + (f.flow ? Math.sin(f.time * 0.9) * 0.05 : 0);

    // Anchor: a cool pulse invites the thread; crimson once connected.
    const invite = f.anchorInvite * (f.flow ? 0.6 + 0.4 * Math.sin(f.time * 3.2) : 0.9);
    this.anchorGemMat.color
      .copy(this.cool)
      .multiplyScalar(0.25 + invite * 2.4)
      .lerp(this.crimson.clone().multiplyScalar(3), Math.min(1, f.conduit * 1.5));
    this.anchorRing.rotation.z = f.drift * 0.4 * (f.anchorInvite + f.ring);

    // Bridge: one ghostly segment while dormant; several assemble, fading with distance, when awake.
    this.bridgeSegments.forEach((seg, i) => {
      const built = Math.min(1, Math.max(0, f.bridge * 7.5 - i));
      const fade = 1 - i / 7.5;
      const opacity = Math.max(i === 0 ? 0.22 : 0, built * fade * 0.85);
      const mat = seg.material as THREE.MeshStandardMaterial;
      mat.opacity = opacity;
      seg.visible = opacity > 0.01;
      seg.position.y = -0.16 - (1 - built) * (i === 0 ? 0 : 1.5);
    });

    // Markers bob and turn; the hint path fades after a while.
    for (const marker of this.markers.values()) {
      if (!marker.group.visible) continue;
      marker.group.rotation.y = f.drift * 1.2;
      marker.group.position.y = marker.baseY + (f.flow ? Math.sin(f.time * 2) * 0.08 : 0);
    }
    if (this.pathMesh) {
      this.pathAge += dt;
      this.pathMat.uniforms.uProgress.value = Math.min(1, this.pathAge / 1.4);
      this.pathMat.uniforms.uIntensity.value = 1.0 * Math.min(1, Math.max(0, (18 - this.pathAge) / 2));
      if (this.pathAge > 18) this.clearPath();
    }
  }
}
