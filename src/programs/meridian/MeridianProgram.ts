import * as THREE from 'three';
import { damp, mulberry32 } from '../../core/math';
import type { Circle, Vec2 } from '../../core/navigation';
import { ENTITY_IDS, type EntityId } from '../../quests/001-invisible-city/scenario';
import { FOG_DENSITY, HEX, HORIZON, color } from '../../world/palette';
import { createReveal, materializable, revealDepthMaterial, revealMesh, type Reveal } from '../../world/materialize';
import type { Program } from '../Program';

const POST_HEIGHT = 1.22;
/** How far the Lens reaches from the middle of the city. */
const LENS_RADIUS = 17.5;
const WIDER_RADIUS = 31;
/** Every segment of a route takes the same time to cross: the model counts segments, not speed. */
/** Slow enough to follow with the eye, and for Quinn to say what is happening as it happens. */
const SEGMENT_SECONDS = 2.3;
/** The stretch of the existing route that runs between other people's networks. */
const UNSEEN_SEGMENT = 1;
const GREY = 0x7d8794;

interface Site {
  /** Centre of the plinth, in the city's own coordinates (forward is -z). */
  x: number;
  z: number;
  r: number;
  /** Height of its tallest roof. */
  top: number;
}

const polar = (deg: number, dist: number): { x: number; z: number } => {
  const a = (deg * Math.PI) / 180;
  return { x: Math.sin(a) * dist, z: -Math.cos(a) * dist };
};

/**
 * Where everything stands. Meridian and the payment processor are next door to each other,
 * straight ahead. The two networks the payment crosses today are far behind them, so the
 * detour can be seen whole. The geography never changes; only what is known about it does.
 */
const SITES: Record<EntityId, Site> = {
  meridian: { ...polar(-15, 7.6), r: 2.1, top: 3.75 },
  payments: { ...polar(15, 7.0), r: 1.45, top: 1.9 },
  cloud: { ...polar(-58, 8.4), r: 1.5, top: 1.85 },
  recovery: { ...polar(-104, 8.0), r: 1.3, top: 0.6 },
  ai: { ...polar(58, 8.4), r: 1.5, top: 2.45 },
  transit_a: { ...polar(-32, 13.5), r: 0.95, top: 2.35 },
  transit_b: { ...polar(30, 13.5), r: 0.95, top: 2.35 },
};

/** Height of a building by where it stands. Each participant has its own silhouette. */
function heightFor(id: EntityId, d: number, r: number, rand: () => number): number | null {
  switch (id) {
    case 'meridian':
      return 0.45 + 3.0 * Math.exp(-((d / 0.8) ** 2)) + rand() * 0.3;
    case 'payments':
      return rand() < 0.18 ? 1.3 + rand() * 0.5 : 0.45 + rand() * 0.6;
    case 'cloud':
      return 0.3 + 1.45 * Math.max(0, 1 - (d / r) ** 2) + rand() * 0.08;
    case 'ai':
      return rand() < 0.5 ? null : 0.5 + rand() * 1.9;
    case 'recovery':
      return rand() < 0.3 ? null : 0.22 + rand() * 0.3;
    case 'transit_a':
    case 'transit_b':
      return d < 0.2 ? 2.3 : rand() < 0.55 ? null : 0.2 + rand() * 0.25;
  }
}

// A line is a thin tube. Seen from far above it would vanish, so it is thickened with
// distance to keep roughly the same weight on screen.
const LINE_VERTEX = /* glsl */ `
  uniform float uRadius;
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    float want = max(uRadius, vDepth * 0.0013);
    mv = modelViewMatrix * vec4(position + normal * (want - uRadius), 1.0);
    gl_Position = projectionMatrix * mv;
  }
`;

// One shader for every line in the city. Style says what the line is, by shape:
// 0 solid (something that exists), 1 dashed (a possibility), 2 dotted (unverified).
const LINE_FRAGMENT = /* glsl */ `
  uniform float uDraw;
  uniform float uStyle;
  uniform float uTime;
  uniform float uLength;
  uniform float uFlow;
  uniform float uAlpha;
  uniform vec3 uColor;
  uniform vec3 uFog;
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    if (vUv.x > uDraw) discard;
    float s = vUv.x * uLength;
    if (uStyle > 0.5 && uStyle < 1.5 && fract(s / 0.46) > 0.56) discard;
    if (uStyle > 1.5 && fract(s / 0.2) > 0.32) discard;
    float bead = pow(0.5 + 0.5 * sin(s * 1.6 - uTime * 4.0), 48.0);
    vec3 col = mix(uColor, vec3(1.0, 0.82, 0.8), clamp(bead * uFlow, 0.0, 1.0) * 0.75);
    float fog = 1.0 - exp(-${FOG_DENSITY * FOG_DENSITY} * vDepth * vDepth);
    gl_FragColor = vec4(mix(col, uFog, fog), uAlpha);
  }
`;

type LineMode = 'hidden' | 'solid' | 'dashed' | 'dotted';

interface Line {
  mesh: THREE.Mesh;
  curve: THREE.Curve<THREE.Vector3>;
  uniforms: {
    uDraw: { value: number };
    uStyle: { value: number };
    uFlow: { value: number };
    uAlpha: { value: number };
    uColor: { value: THREE.Color };
  };
  mode: LineMode;
}

/** What the quest wants shown. The program eases toward it; it never decides any of it. */
export interface MeridianView {
  lens: boolean;
  /** Participants with an active, confirmed link. */
  links: Set<string>;
  /** Buildings that are alive because of what the player chose. */
  lit: Set<string>;
  /** The broader ecosystem beyond Meridian, shown when the player steps back. */
  wider: boolean;
}

interface Journey {
  lines: Line[];
  stops: EntityId[];
  index: number;
  t: number;
  trace: boolean;
  onHop: (id: EntityId, last: boolean) => void;
}

/**
 * The Invisible City: Meridian Financial's infrastructure in miniature, set down around the
 * player. This class only draws. Which lines exist, what is lit and whether the Lens is on
 * are told to it through `view`; the rules live in the quest's model.
 */
export class MeridianProgram implements Program {
  readonly id = 'invisible-city';
  readonly title = 'The Invisible City';
  readonly description = 'Quest 001. A fictional company, the partners it depends on, and the connections it cannot yet see.';
  readonly group = new THREE.Group();
  readonly reveal = createReveal(color(HEX.red), 2.0, 0.35);
  readonly reach = 16;
  /** A whole business is easier to read from above and behind than from the street. */
  readonly viewHeight = 0.5;
  readonly obstacles: Circle[] = [];
  /** Things that stand in the way only once the wider ecosystem has been shown. */
  readonly widerObstacles: Circle[] = [];
  readonly view: MeridianView = { lens: false, links: new Set(), lit: new Set(), wider: false };

  private wider: Reveal = createReveal(color(HEX.red), 2.4, 0.3);
  private lit = { value: new Array<number>(8).fill(0) };
  private time = { value: 0 };
  private world = new Map<EntityId, { post: THREE.Vector3; anchor: THREE.Vector3; centre: THREE.Vector3; dist: number }>();
  private widerSites: { x: number; z: number; r: number; top: number }[] = [];
  private markers = new Map<EntityId, THREE.Mesh>();
  private pulses = new Map<EntityId, number>();
  private route: Line[] = [];
  private candidates = new Map<string, Line>();
  private widerLines: Line[] = [];
  private packet: THREE.Mesh;
  private journey: Journey | null = null;
  /** How far the travelling request has gone out of sight, 0..1. */
  private packetUnseen = 0;
  private packetRed = color(HEX.red);
  private packetGrey = color(GREY);
  /** How much of the existing route has been traced so far, in segments. */
  private routeDrawn = 0;
  private lensP = 0;
  private widerP = 0;
  private dome: THREE.Mesh;
  private domeUniforms = { uOn: { value: 0 }, uSweep: { value: 0 }, uColor: { value: color(HEX.red) } };
  private scratch = new THREE.Vector3();

  constructor() {
    this.buildCity();
    this.buildPosts();
    this.buildLines();
    this.buildWider();
    this.dome = this.buildDome();
    this.packet = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 24, 16),
      new THREE.MeshPhysicalMaterial({ color: color(HEX.red), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true }),
    );
    this.packet.visible = false;
    this.packet.castShadow = true;
    this.group.add(this.packet);
  }

  // --- Building ---------------------------------------------------------------

  private blockMaterial(reveal: Reveal): THREE.Material {
    return materializable(new THREE.MeshStandardMaterial({ color: color(HEX.paper), roughness: 0.6 }), reveal, true, {
      key: 'meridian-blocks',
      apply: (shader) => {
        shader.uniforms.uLit = this.lit;
        shader.uniforms.uCityTime = this.time;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nattribute float aSite;\nattribute float aSeed;\nvarying vec3 vBlock;\nvarying vec3 vBlockSize;\nvarying vec3 vBlockNormal;\nvarying float vSite;\nvarying float vSeed;',
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vBlock = position;
            vBlockNormal = normal;
            vBlockSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
            vSite = aSite;
            vSeed = aSeed;`,
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uLit[8];
            uniform float uCityTime;
            varying vec3 vBlock;
            varying vec3 vBlockSize;
            varying vec3 vBlockNormal;
            varying float vSite;
            varying float vSeed;
            float siteHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
          )
          .replace(
            '#include <opaque_fragment>',
            `
            float siteLife = uLit[int(vSite + 0.5)];
            if (siteLife > 0.001 && abs(vBlockNormal.y) < 0.5) {
              // A building that a connection has reached shows it: a red line at the roof, and lit windows.
              float fromTop = (1.0 - vBlock.y) * vBlockSize.y;
              float crown = step(fromTop, 0.022);
              float across = (abs(vBlockNormal.x) > 0.5 ? vBlock.z * vBlockSize.z : vBlock.x * vBlockSize.x) + 10.0;
              vec2 grid = vec2(across / 0.075, fromTop / 0.1);
              vec2 cell = floor(grid);
              vec2 inCell = fract(grid);
              float lit = step(0.9, siteHash(cell + vSeed * 91.0 + floor(uCityTime * 0.3 + siteHash(cell) * 6.0) * 0.13));
              float window = lit * step(0.28, inCell.x) * step(inCell.x, 0.72) * step(0.25, inCell.y) * step(inCell.y, 0.7) * step(0.09, fromTop);
              outgoingLight = mix(outgoingLight, uMzAccent, max(crown, window * 0.85) * siteLife);
            }
            #include <opaque_fragment>`,
          );
      },
    });
  }

  private blocksMesh(blocks: { x: number; z: number; w: number; d: number; h: number; site: number; seed: number }[], reveal: Reveal): THREE.InstancedMesh {
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mesh = new THREE.InstancedMesh(box, this.blockMaterial(reveal), blocks.length);
    const sites = new Float32Array(blocks.length);
    const seeds = new Float32Array(blocks.length);
    const m = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    blocks.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, 0.05, b.z), quat, new THREE.Vector3(b.w, b.h, b.d));
      mesh.setMatrixAt(i, m);
      sites[i] = b.site;
      seeds[i] = b.seed;
    });
    box.setAttribute('aSite', new THREE.InstancedBufferAttribute(sites, 1));
    box.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    mesh.customDepthMaterial = revealDepthMaterial(reveal, true);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  private buildCity(): void {
    const rand = mulberry32(20261205);
    const pitch = 0.37;
    const blocks: { x: number; z: number; w: number; d: number; h: number; site: number; seed: number }[] = [];
    const paper = new THREE.MeshStandardMaterial({ color: color(HEX.paper), roughness: 0.55 });
    ENTITY_IDS.forEach((id, site) => {
      const s = SITES[id];
      const span = Math.ceil(s.r / pitch);
      for (let i = -span; i <= span; i++) {
        for (let j = -span; j <= span; j++) {
          if ((i + 102) % 5 === 4 || (j + 102) % 5 === 4) continue;
          const x = i * pitch;
          const z = j * pitch;
          const d = Math.hypot(x, z);
          if (d > s.r - 0.24) continue;
          const h = heightFor(id, d, s.r, rand);
          if (h === null) continue;
          const slim = id === 'ai' ? 0.2 : 0.29;
          blocks.push({ x: s.x + x, z: s.z + z, w: slim + rand() * 0.04, d: slim + rand() * 0.04, h, site, seed: rand() });
        }
      }
      const plinth = revealMesh(new THREE.Mesh(new THREE.CylinderGeometry(s.r, s.r, 0.05, 72).translate(0, 0.025, 0), paper), this.reveal);
      plinth.position.set(s.x, 0, s.z);
      this.group.add(plinth);
    });
    this.group.add(this.blocksMesh(blocks, this.reveal));
  }

  private postOf(id: EntityId): { x: number; z: number } {
    const s = SITES[id];
    const dist = Math.hypot(s.x, s.z);
    const k = (dist - s.r - 0.55) / dist;
    return { x: s.x * k, z: s.z * k };
  }

  private anchorOf(id: EntityId): THREE.Vector3 {
    const s = SITES[id];
    return new THREE.Vector3(s.x, s.top + 0.38, s.z);
  }

  private buildPosts(): void {
    const metal = new THREE.MeshStandardMaterial({ color: color(0xe2e6eb), roughness: 0.22, metalness: 1 });
    const stem = new THREE.CylinderGeometry(0.028, 0.04, POST_HEIGHT - 0.12, 20).translate(0, (POST_HEIGHT - 0.12) / 2, 0);
    const foot = new THREE.CylinderGeometry(0.17, 0.19, 0.035, 40).translate(0, 0.0175, 0);
    // A flat ring at the top: something to look into, not something to take.
    const eye = new THREE.TorusGeometry(0.085, 0.009, 10, 48).translate(0, POST_HEIGHT - 0.02, 0);
    const tip = new THREE.SphereGeometry(0.06, 20, 14);
    for (const id of ENTITY_IDS) {
      const p = this.postOf(id);
      const post = new THREE.Group();
      post.position.set(p.x, 0, p.z);
      // The ring faces back toward where the player arrives.
      post.rotation.y = Math.atan2(p.x, p.z);
      for (const geo of [stem, foot, eye]) post.add(revealMesh(new THREE.Mesh(geo, metal), this.reveal));
      this.group.add(post);

      // A small marker above each roof: where lines leave from and arrive.
      const marker = revealMesh(new THREE.Mesh(tip, id === 'meridian' ? new THREE.MeshPhysicalMaterial({ color: color(HEX.red), roughness: 0.25, clearcoat: 1 }) : metal), this.reveal);
      marker.position.copy(this.anchorOf(id));
      this.markers.set(id, marker);
      this.group.add(marker);
    }
  }

  private makeLine(from: THREE.Vector3, to: THREE.Vector3, lift: number, radius: number, hex: number): Line {
    const span = from.distanceTo(to);
    const apex = from.clone().lerp(to, 0.5).setY(Math.max(from.y, to.y) + lift + span * 0.13);
    const curve = new THREE.QuadraticBezierCurve3(from, apex, to);
    const uniforms = {
      uDraw: { value: 0 },
      uStyle: { value: 0 },
      uFlow: { value: 0 },
      uAlpha: { value: 0 },
      uTime: this.time,
      uLength: { value: curve.getLength() },
      uRadius: { value: radius },
      uColor: { value: color(hex) },
      uFog: { value: HORIZON },
    };
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 72, radius, 8),
      new THREE.ShaderMaterial({ uniforms, vertexShader: LINE_VERTEX, fragmentShader: LINE_FRAGMENT, transparent: true }),
    );
    mesh.visible = false;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return { mesh, curve, uniforms, mode: 'hidden' };
  }

  private buildLines(): void {
    const a = (id: EntityId): THREE.Vector3 => this.anchorOf(id);
    // The way a payment request travels today: three segments, drawn as it passes.
    this.route = [
      this.makeLine(a('meridian'), a('transit_a'), 0.9, 0.011, GREY),
      this.makeLine(a('transit_a'), a('transit_b'), 0.9, 0.011, GREY),
      this.makeLine(a('transit_b'), a('payments'), 0.9, 0.011, GREY),
    ];
    // What could be connected. The payment link is a short hop: the two are next door.
    this.candidates.set('payments', this.makeLine(a('meridian'), a('payments'), 0.35, 0.016, HEX.red));
    this.candidates.set('cloud', this.makeLine(a('meridian'), a('cloud'), 0.6, 0.016, HEX.red));
    this.candidates.set('ai', this.makeLine(a('meridian'), a('ai'), 0.6, 0.016, HEX.red));
    this.candidates.set('recovery', this.makeLine(a('meridian'), a('recovery'), 0.6, 0.012, GREY));
  }

  /** The broader ecosystem: other enterprises, far out, that arrive when the player steps back. */
  private buildWider(): void {
    const rand = mulberry32(8128);
    const paper = new THREE.MeshStandardMaterial({ color: color(HEX.paper), roughness: 0.55 });
    const blocks: { x: number; z: number; w: number; d: number; h: number; site: number; seed: number }[] = [];
    const count = 22;
    for (let i = 0; i < count; i++) {
      const p = polar((i / count) * 360 + (rand() - 0.5) * 8, 18 + rand() * 9);
      const r = 1.0 + rand() * 0.7;
      let top = 0;
      for (let k = 0; k < 22; k++) {
        const ang = rand() * Math.PI * 2;
        const d = Math.sqrt(rand()) * (r - 0.25);
        const h = 0.3 + rand() * (k < 4 ? 2.3 : 0.8);
        top = Math.max(top, h);
        blocks.push({ x: p.x + Math.cos(ang) * d, z: p.z + Math.sin(ang) * d, w: 0.26, d: 0.26, h, site: 7, seed: rand() });
      }
      const plinth = revealMesh(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05, 48).translate(0, 0.025, 0), paper), this.wider);
      plinth.position.set(p.x, 0, p.z);
      this.group.add(plinth);
      this.widerSites.push({ x: p.x, z: p.z, r, top });
    }
    this.group.add(this.blocksMesh(blocks, this.wider));

    // Possibilities between them, and between some of them and Meridian. Dashed: none of it exists yet.
    const roof = (s: { x: number; z: number; top: number }): THREE.Vector3 => new THREE.Vector3(s.x, s.top + 0.3, s.z);
    for (let i = 0; i < count; i++) {
      if (i % 3 !== 2) this.widerLines.push(this.makeLine(roof(this.widerSites[i]), roof(this.widerSites[(i + 1) % count]), 0.5, 0.014, HEX.red));
    }
    for (const i of [1, 5, 10, 14, 19]) this.widerLines.push(this.makeLine(this.anchorOf('meridian'), roof(this.widerSites[i]), 0.8, 0.014, HEX.red));
  }

  /** The Lens, as something in the world: a faint dome of ruled lines that sweeps out over the city. */
  private buildDome(): THREE.Mesh {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: this.domeUniforms,
        vertexShader: /* glsl */ `
          varying vec3 vP;
          void main() {
            vP = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uOn;
          uniform float uSweep;
          uniform vec3 uColor;
          varying vec3 vP;
          float rule(float x) {
            float f = abs(fract(x) - 0.5);
            return 1.0 - smoothstep(0.0, fwidth(x) * 1.4, 0.5 - f);
          }
          void main() {
            float lat = asin(clamp(vP.y, -1.0, 1.0)) / 1.5708;
            float lon = atan(vP.z, vP.x) / 6.28318;
            float grid = max(rule(lat * 7.0), rule(lon * 28.0) * step(lat, 0.93));
            float rim = 1.0 - smoothstep(0.0, 0.014, vP.y);
            float alpha = (grid * (0.15 + 0.3 * uSweep) + rim * (0.12 + 0.6 * uSweep)) * uOn;
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        fog: false,
      }),
    );
    dome.visible = false;
    dome.frustumCulled = false;
    dome.renderOrder = 2;
    this.group.add(dome);
    return dome;
  }

  // --- Where things are ---------------------------------------------------------

  place(player: Vec2, yaw: number): void {
    // The city is set down around the player: they stand in its open middle.
    this.group.position.set(player.x, 0, player.z);
    this.group.rotation.y = yaw;
    this.group.updateMatrixWorld(true);
    this.reveal.origin.value.set(player.x, 0, player.z);
    this.wider.origin.value.set(player.x, 0, player.z);
    this.obstacles.length = 0;
    this.widerObstacles.length = 0;
    this.world.clear();
    for (const id of ENTITY_IDS) {
      const s = SITES[id];
      const p = this.postOf(id);
      const centre = new THREE.Vector3(s.x, 0, s.z).applyMatrix4(this.group.matrixWorld);
      const post = new THREE.Vector3(p.x, 0, p.z).applyMatrix4(this.group.matrixWorld);
      const anchor = this.anchorOf(id).applyMatrix4(this.group.matrixWorld);
      this.world.set(id, { post, anchor, centre, dist: Math.hypot(s.x, s.z) });
      this.obstacles.push({ x: centre.x, z: centre.z, r: s.r + 0.05 }, { x: post.x, z: post.z, r: 0.14 });
    }
    for (const s of this.widerSites) {
      const c = new THREE.Vector3(s.x, 0, s.z).applyMatrix4(this.group.matrixWorld);
      this.widerObstacles.push({ x: c.x, z: c.z, r: s.r + 0.05 });
    }
  }

  /** Where an entity's post stands, in the world. Valid while the program is placed. */
  post(id: EntityId): THREE.Vector3 {
    return this.world.get(id)!.post;
  }

  /** The point above an entity's roof where lines meet and labels sit. */
  anchor(id: EntityId): THREE.Vector3 {
    return this.world.get(id)!.anchor;
  }

  get centre(): THREE.Vector3 {
    return this.group.position;
  }

  /** Whether the player is looking at an entity: for click-to-walk. */
  pick(origin: THREE.Vector3, direction: THREE.Vector3): EntityId | null {
    let best: EntityId | null = null;
    let bestT = Infinity;
    for (const id of ENTITY_IDS) {
      const w = this.world.get(id);
      if (!w) continue;
      for (const target of [this.scratch.copy(w.post).setY(POST_HEIGHT * 0.6), w.centre.clone().setY(SITES[id].top * 0.5)]) {
        const reach = target === this.scratch ? 0.7 : SITES[id].r;
        target.sub(origin);
        const t = target.dot(direction);
        if (t <= 0) continue;
        const miss = Math.sqrt(Math.max(0, target.lengthSq() - t * t));
        if (miss < reach && t < bestT) {
          best = id;
          bestT = t;
        }
      }
    }
    return best;
  }

  // --- What is shown -------------------------------------------------------------

  /** How far the Lens has swept past an entity, 0..1. Labels and possibilities follow it. */
  lensSeen(id: EntityId): number {
    const w = this.world.get(id);
    if (!w) return 0;
    return Math.min(1, Math.max(0, (this.lensP * LENS_RADIUS - w.dist) / 1.4 + (this.lensP >= 1 ? 1 : 0)));
  }

  get lensProgress(): number {
    return this.lensP;
  }

  get widerProgress(): number {
    return this.widerP;
  }

  /** How much of the existing route has been traced, in segments (0..3). */
  get traced(): number {
    return this.routeDrawn;
  }

  /** How far out of sight the travelling request is, 0..1. */
  get unseen(): number {
    return this.journey ? this.packetUnseen : 0;
  }

  /** True while a payment request is travelling. */
  get sending(): boolean {
    return this.journey !== null;
  }

  /** How alive the city is, 0..1. For sound. */
  life(): number {
    let sum = 0;
    for (let i = 0; i < ENTITY_IDS.length; i++) sum += this.lit.value[i];
    return sum / ENTITY_IDS.length;
  }

  /**
   * Sends a payment request along a route. `onHop` is called as it reaches each stop after
   * the first. A request already travelling is replaced.
   */
  send(stops: readonly EntityId[], onHop: (id: EntityId, last: boolean) => void): void {
    const direct = stops.length === 2;
    this.journey = { lines: direct ? [this.candidates.get('payments')!] : this.route, stops: [...stops], index: 0, t: 0, trace: !direct, onHop };
    if (!direct) this.routeDrawn = 0;
    this.packet.visible = true;
    this.packet.position.copy(this.journey.lines[0].curve.getPoint(0));
    this.pulses.set(stops[0], 1);
  }

  cancelPacket(): void {
    this.journey = null;
    this.packet.visible = false;
  }

  onUnload(): void {
    this.cancelPacket();
  }

  /** Puts the city back exactly as it first arrives, at once. */
  resetState(): void {
    this.cancelPacket();
    this.view.lens = false;
    this.view.wider = false;
    this.view.links.clear();
    this.view.lit.clear();
    this.routeDrawn = 0;
    this.lensP = 0;
    this.widerP = 0;
    this.wider.front.value = 0;
    this.lit.value.fill(0);
    this.pulses.clear();
    for (const line of [...this.route, ...this.candidates.values(), ...this.widerLines]) {
      line.mode = 'hidden';
      line.uniforms.uAlpha.value = 0;
      line.uniforms.uDraw.value = 0;
      line.mesh.visible = false;
    }
    this.dome.visible = false;
  }

  private setMode(line: Line, mode: LineMode, hex: number | null = null): void {
    if (line.mode !== mode) {
      // A link that has just been made is drawn from its start, so it is seen being made.
      if (mode === 'solid' || line.mode === 'hidden') line.uniforms.uDraw.value = 0;
      line.mode = mode;
    }
    if (hex !== null) line.uniforms.uColor.value.setHex(hex);
  }

  update(dt: number, time: number, presence: number, reducedMotion: boolean): void {
    this.time.value = reducedMotion ? time * 0.25 : time;
    const settled = presence >= 1;
    const eased = presence * presence * (3 - 2 * presence);

    // The Lens sweeps out; under reduced motion it simply fades in.
    const lensWant = settled && this.view.lens ? 1 : 0;
    const lensRate = lensWant ? (reducedMotion ? 3 : 1 / 1.8) : 2.2;
    this.lensP = lensWant > this.lensP ? Math.min(1, this.lensP + lensRate * dt) : Math.max(lensWant, this.lensP - lensRate * dt);
    const sweep = this.lensP * this.lensP * (3 - 2 * this.lensP);
    this.dome.visible = this.lensP > 0.001;
    this.dome.scale.setScalar(reducedMotion ? LENS_RADIUS : Math.max(0.01, sweep * LENS_RADIUS));
    this.domeUniforms.uOn.value = (reducedMotion ? sweep : Math.min(1, this.lensP * 6)) * eased;
    this.domeUniforms.uSweep.value = lensWant ? 1 - sweep : 0;

    // The wider ecosystem arrives on its own front, and leaves with the rest.
    const widerWant = settled && this.view.wider ? 1 : 0;
    this.widerP = widerWant > this.widerP ? Math.min(1, this.widerP + dt / 3.4) : Math.max(widerWant, this.widerP - dt / 1.2);
    const widerEase = this.widerP * this.widerP * (3 - 2 * this.widerP);
    this.wider.front.value = widerEase >= 1 && settled ? WIDER_RADIUS + 1000 : widerEase * WIDER_RADIUS * eased;

    ENTITY_IDS.forEach((id, i) => {
      this.lit.value[i] = damp(this.lit.value[i], settled && this.view.lit.has(id) ? 1 : 0, 3, dt);
      const pulse = Math.max(0, (this.pulses.get(id) ?? 0) - dt * 1.6);
      this.pulses.set(id, pulse);
      this.markers.get(id)!.scale.setScalar(1 + pulse * 1.4);
    });
    this.lit.value[7] = 0;

    // The payment request.
    const j = this.journey;
    if (j) {
      j.t += dt / SEGMENT_SECONDS;
      if (j.t >= 1) {
        j.index += 1;
        j.t = 0;
        const stop = j.stops[j.index];
        const last = j.index >= j.stops.length - 1;
        this.pulses.set(stop, 1);
        if (j.trace) this.routeDrawn = Math.max(this.routeDrawn, j.index);
        if (last) this.cancelPacket();
        j.onHop(stop, last);
      }
      if (this.journey === j) {
        const k = j.t * j.t * (3 - 2 * j.t);
        this.packet.position.copy(j.lines[j.index].curve.getPoint(k));
        if (j.trace) this.routeDrawn = Math.max(this.routeDrawn, j.index + k);
        // Between other people's networks the request is out of Meridian's sight: it goes
        // faint and grey, and comes back as itself on the far side. It does not slow down.
        const unseen = j.trace && j.index === UNSEEN_SEGMENT ? Math.min(1, Math.min(j.t, 1 - j.t) * 7) : 0;
        this.packetUnseen = damp(this.packetUnseen, unseen, 14, dt);
      } else {
        this.packetUnseen = 0;
      }
      const material = this.packet.material as THREE.MeshPhysicalMaterial;
      material.opacity = 1 - 0.88 * this.packetUnseen;
      material.color.copy(this.packetRed).lerp(this.packetGrey, this.packetUnseen);
      this.packet.scale.setScalar(1 - 0.35 * this.packetUnseen);
      this.packet.castShadow = this.packetUnseen < 0.5;
    }

    // Lines. The existing route is grey and solid, and fades back once there is another way.
    const direct = this.view.links.has('payments');
    this.route.forEach((line, i) => {
      const drawn = Math.min(1, Math.max(0, this.routeDrawn - i));
      this.setMode(line, drawn > 0 ? 'solid' : 'hidden');
      line.uniforms.uDraw.value = drawn;
      // The stretch nobody at Meridian can see into is drawn broken.
      line.uniforms.uStyle.value = i === UNSEEN_SEGMENT ? 2 : 0;
      line.uniforms.uAlpha.value = damp(line.uniforms.uAlpha.value, drawn > 0 ? (direct ? 0.4 : 0.95) * eased : 0, 6, dt);
      line.mesh.visible = line.uniforms.uAlpha.value > 0.01;
    });
    for (const [id, line] of this.candidates) {
      const linked = this.view.links.has(id);
      const seen = this.lensSeen(id as EntityId) > 0.5;
      if (linked) this.setMode(line, 'solid', HEX.red);
      else if (seen) this.setMode(line, id === 'recovery' ? 'dotted' : 'dashed', id === 'recovery' ? GREY : HEX.red);
      else this.setMode(line, 'hidden');
      this.stepLine(line, dt, eased, reducedMotion, linked ? 1 : 0.9);
    }
    for (const line of this.widerLines) {
      this.setMode(line, this.widerP > 0.55 ? 'dashed' : 'hidden');
      this.stepLine(line, dt, eased, reducedMotion, 0.7);
    }
  }

  private stepLine(line: Line, dt: number, presence: number, reducedMotion: boolean, alpha: number): void {
    const u = line.uniforms;
    const shown = line.mode !== 'hidden';
    if (shown) u.uDraw.value = Math.min(1, u.uDraw.value + dt / 0.9);
    u.uStyle.value = line.mode === 'dashed' ? 1 : line.mode === 'dotted' ? 2 : 0;
    u.uFlow.value = line.mode === 'solid' && !reducedMotion ? 1 : 0;
    u.uAlpha.value = damp(u.uAlpha.value, shown ? alpha * presence : 0, 7, dt);
    line.mesh.visible = u.uAlpha.value > 0.01;
  }
}
