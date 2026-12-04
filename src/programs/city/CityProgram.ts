import * as THREE from 'three';
import { damp, mulberry32 } from '../../core/math';
import type { Circle, Vec2 } from '../../core/navigation';
import { FOG_DENSITY, HEX, HORIZON, color } from '../../world/palette';
import { createReveal, materializable, revealDepthMaterial, revealMesh } from '../../world/materialize';
import type { Program } from '../Program';
import { CityGraph } from './graph';
import { Strand } from './Strand';

/** The five places in the miniature city. The Exchange stands in the middle. */
export const CITY_NODES = ['exchange', 'harbour', 'works', 'archive', 'garden'] as const;
export type CityNode = (typeof CITY_NODES)[number];

const DISTRICT_RADIUS = 8.6;
const ISLAND = { exchange: 1.75, district: 2.3 };
const POST_HEIGHT = 1.22;
/** How far in front of the player the middle of the city is set down. */
const AHEAD = 4.8;

interface NodeLayout {
  /** Centre of the island, in the city's own coordinates. */
  cx: number;
  cz: number;
  r: number;
  /** Where its post stands. */
  px: number;
  pz: number;
}

function layout(): Record<CityNode, NodeLayout> {
  const d = DISTRICT_RADIUS / Math.SQRT2;
  const post = (DISTRICT_RADIUS - ISLAND.district - 0.6) / Math.SQRT2;
  const district = (sx: number, sz: number): NodeLayout => ({ cx: sx * d, cz: sz * d, r: ISLAND.district, px: sx * post, pz: sz * post });
  return {
    exchange: { cx: 0, cz: 0, r: ISLAND.exchange, px: 0, pz: ISLAND.exchange + 0.6 },
    harbour: district(-1, 1),
    works: district(1, 1),
    archive: district(1, -1),
    garden: district(-1, -1),
  };
}

/** Height of a building, by where it stands and which district it belongs to. */
function heightFor(node: CityNode, x: number, z: number, r: number, rand: () => number): number | null {
  const d = Math.hypot(x, z);
  switch (node) {
    case 'exchange':
      return 0.35 + 1.6 * Math.exp(-((d / 0.75) ** 2)) + rand() * 0.25;
    case 'harbour':
      return rand() < 0.14 ? 1.3 + rand() * 0.5 : 0.22 + rand() * 0.3;
    case 'works':
      return 0.5 + rand() * 0.55;
    case 'archive':
      return 0.3 + ((z + r) / (2 * r)) * 1.5 + rand() * 0.12;
    case 'garden':
      return rand() < 0.42 ? null : 0.3 + rand() * 1.0;
  }
}

const ARC_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const ARC_FRAGMENT = /* glsl */ `
  uniform float uDraw;
  uniform float uFrom;
  uniform float uTime;
  uniform float uLength;
  uniform float uFlow;
  uniform vec3 uColor;
  uniform vec3 uFog;
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    float along = mix(vUv.x, 1.0 - vUv.x, uFrom);
    if (along > uDraw) discard;
    // Traffic: brighter beads travelling both ways along the thread.
    float there = pow(0.5 + 0.5 * sin(vUv.x * uLength * 1.6 - uTime * 4.0), 48.0);
    float back = pow(0.5 + 0.5 * sin(vUv.x * uLength * 1.6 + uTime * 3.1 + 1.7), 48.0);
    vec3 col = mix(uColor, vec3(1.0, 0.82, 0.8), clamp((there + back) * uFlow, 0.0, 1.0) * 0.75);
    float fog = 1.0 - exp(-${FOG_DENSITY * FOG_DENSITY} * vDepth * vDepth);
    gl_FragColor = vec4(mix(col, uFog, fog), 1.0);
  }
`;

interface Arc {
  a: CityNode;
  b: CityNode;
  mesh: THREE.Mesh;
  uniforms: { uDraw: { value: number }; uFrom: { value: number }; uTime: { value: number }; uFlow: { value: number } };
  want: number;
}

/**
 * The interconnection simulation: a whole city in miniature, set down around the player.
 *
 * Five places, each complete in itself, none able to reach another. Every post holds a
 * thread. Carry one to another post and the two can reach each other; a thread already
 * there is taken away again. Places that reach each other through the Exchange need no
 * thread of their own. Nothing is scored. The city simply shows what follows.
 */
export class CityProgram implements Program {
  readonly id = 'city';
  readonly title = 'The interconnection simulation';
  readonly description = 'A miniature city of five places that cannot reach each other until threads are carried between them.';
  readonly group = new THREE.Group();
  readonly reveal = createReveal(color(HEX.red), 2.2, 0.35);
  readonly reach = DISTRICT_RADIUS + ISLAND.district + 3.5;
  readonly obstacles: Circle[] = [];
  readonly graph = new CityGraph(CITY_NODES);
  /** The post the carried thread comes from, or null when the player's hands are empty. */
  carryingFrom: CityNode | null = null;
  /** 0..1, how fully the whole city is connected. Eases in when the last thread lands. */
  awake = 0;
  /** Set by the shell: the thread in the player's hand follows this camera. */
  camera: THREE.Camera | null = null;

  private nodes = layout();
  private world = new Map<CityNode, { post: THREE.Vector3; top: THREE.Vector3; centre: THREE.Vector3 }>();
  private alive = { value: [0, 0, 0, 0, 0] };
  private awakeUniform = { value: 0 };
  private time = { value: 0 };
  private beads = new Map<CityNode, THREE.Mesh>();
  private arcs: Arc[] = [];
  private strand = new Strand();
  private hand = new THREE.Vector3();
  private handDir = new THREE.Vector3();
  private handRight = new THREE.Vector3();
  private planUniforms: Record<string, { value: unknown }>;

  constructor() {
    this.buildIslands();
    this.buildPosts();
    this.planUniforms = this.buildPlan();
    this.buildArcs();
    this.group.add(this.strand.mesh);
  }

  private buildIslands(): void {
    const rand = mulberry32(20261204);
    const pitch = 0.37;
    const blocks: { x: number; z: number; w: number; d: number; h: number; district: number; seed: number }[] = [];
    CITY_NODES.forEach((node, district) => {
      const n = this.nodes[node];
      const span = Math.ceil(n.r / pitch);
      for (let i = -span; i <= span; i++) {
        for (let j = -span; j <= span; j++) {
          // Leave every fourth row and column open: streets between blocks of three.
          if ((i + 102) % 5 === 4 || (j + 102) % 5 === 4) continue;
          const x = i * pitch;
          const z = j * pitch;
          if (Math.hypot(x, z) > n.r - 0.24) continue;
          const h = heightFor(node, x, z, n.r, rand);
          if (h === null) continue;
          blocks.push({ x: n.cx + x, z: n.cz + z, w: 0.29 + rand() * 0.04, d: 0.29 + rand() * 0.04, h, district, seed: rand() });
        }
      }
    });

    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const material = materializable(new THREE.MeshStandardMaterial({ color: color(HEX.paper), roughness: 0.6 }), this.reveal, true, {
      key: 'city-blocks',
      apply: (shader) => {
        shader.uniforms.uAlive = this.alive;
        shader.uniforms.uAwake = this.awakeUniform;
        shader.uniforms.uCityTime = this.time;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nattribute float aDistrict;\nattribute float aSeed;\nvarying vec3 vBlock;\nvarying vec3 vBlockSize;\nvarying vec3 vBlockNormal;\nvarying float vDistrict;\nvarying float vSeed;',
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vBlock = position;
            vBlockNormal = normal;
            vBlockSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
            vDistrict = aDistrict;
            vSeed = aSeed;`,
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uAlive[5];
            uniform float uAwake;
            uniform float uCityTime;
            varying vec3 vBlock;
            varying vec3 vBlockSize;
            varying vec3 vBlockNormal;
            varying float vDistrict;
            varying float vSeed;
            float cityHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
          )
          .replace(
            '#include <opaque_fragment>',
            `
            float cityLife = uAlive[int(vDistrict + 0.5)];
            if (cityLife > 0.001 && abs(vBlockNormal.y) < 0.5) {
              // A place that can reach another shows it: a red line at every roof, and lit windows.
              float fromTop = (1.0 - vBlock.y) * vBlockSize.y;
              float crown = step(fromTop, 0.022);
              float across = (abs(vBlockNormal.x) > 0.5 ? vBlock.z * vBlockSize.z : vBlock.x * vBlockSize.x) + 10.0;
              vec2 grid = vec2(across / 0.075, fromTop / 0.1);
              vec2 cell = floor(grid);
              vec2 inCell = fract(grid);
              float lit = step(0.93 - uAwake * 0.1, cityHash(cell + vSeed * 91.0 + floor(uCityTime * 0.3 + cityHash(cell) * 6.0) * 0.13));
              float window = lit * step(0.28, inCell.x) * step(inCell.x, 0.72) * step(0.25, inCell.y) * step(inCell.y, 0.7) * step(0.09, fromTop);
              outgoingLight = mix(outgoingLight, uMzAccent, max(crown, window * 0.85) * cityLife);
            }
            #include <opaque_fragment>`,
          );
      },
    });
    const mesh = new THREE.InstancedMesh(box, material, blocks.length);
    const districts = new Float32Array(blocks.length);
    const seeds = new Float32Array(blocks.length);
    const m = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    blocks.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, 0.05, b.z), quat, new THREE.Vector3(b.w, b.h, b.d));
      mesh.setMatrixAt(i, m);
      districts[i] = b.district;
      seeds[i] = b.seed;
    });
    box.setAttribute('aDistrict', new THREE.InstancedBufferAttribute(districts, 1));
    box.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    mesh.customDepthMaterial = revealDepthMaterial(this.reveal, true);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);

    // Each place stands on a low plinth, like a model on its board.
    const paper = new THREE.MeshStandardMaterial({ color: color(HEX.paper), roughness: 0.55 });
    for (const node of CITY_NODES) {
      const n = this.nodes[node];
      const plinth = revealMesh(new THREE.Mesh(new THREE.CylinderGeometry(n.r, n.r, 0.05, 72).translate(0, 0.025, 0), paper), this.reveal);
      plinth.position.set(n.cx, 0, n.cz);
      this.group.add(plinth);
    }
  }

  private buildPosts(): void {
    const metal = new THREE.MeshStandardMaterial({ color: color(0xe2e6eb), roughness: 0.22, metalness: 1 });
    const lacquer = new THREE.MeshPhysicalMaterial({ color: color(HEX.red), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
    const stem = new THREE.CylinderGeometry(0.028, 0.04, POST_HEIGHT - 0.12, 20).translate(0, (POST_HEIGHT - 0.12) / 2, 0);
    const foot = new THREE.CylinderGeometry(0.17, 0.19, 0.035, 40).translate(0, 0.0175, 0);
    const cup = new THREE.TorusGeometry(0.085, 0.009, 10, 48).rotateX(Math.PI / 2).translate(0, POST_HEIGHT - 0.1, 0);
    for (const node of CITY_NODES) {
      const n = this.nodes[node];
      const post = new THREE.Group();
      post.position.set(n.px, 0, n.pz);
      for (const geo of [stem, foot, cup]) post.add(revealMesh(new THREE.Mesh(geo, metal), this.reveal));
      // The thread itself, at rest: a small red bead held in the cup.
      const bead = revealMesh(new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 16), lacquer), this.reveal);
      bead.position.y = POST_HEIGHT;
      post.add(bead);
      this.beads.set(node, bead);
      this.group.add(post);
    }
  }

  /** The city's plan, drawn on the floor: the ring road, the avenues to the middle, each island's edge. */
  private buildPlan(): Record<string, { value: unknown }> {
    const toPlan = (x: number, z: number): THREE.Vector2 => new THREE.Vector2(x, -z);
    const uniforms = {
      uFront: this.reveal.front,
      uBand: this.reveal.band,
      uCentres: { value: CITY_NODES.map((n) => toPlan(this.nodes[n].cx, this.nodes[n].cz)) },
      uRadii: { value: CITY_NODES.map((n) => this.nodes[n].r) },
      uAlive: this.alive,
      uAwake: this.awakeUniform,
      uTime: this.time,
      uAccent: { value: color(HEX.red) },
      uEtch: { value: color(HEX.etch) },
      uFog: { value: HORIZON },
    };
    const plan = new THREE.Mesh(
      new THREE.CircleGeometry(DISTRICT_RADIUS + ISLAND.district + 1.2, 96),
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: /* glsl */ `
          varying vec2 vP;
          varying float vDepth;
          void main() {
            vP = position.xy;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vDepth = -mv.z;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uFront;
          uniform float uBand;
          uniform vec2 uCentres[5];
          uniform float uRadii[5];
          uniform float uAlive[5];
          uniform float uAwake;
          uniform float uTime;
          uniform vec3 uAccent;
          uniform vec3 uEtch;
          uniform vec3 uFog;
          varying vec2 vP;
          varying float vDepth;
          float stroke(float d, float w) {
            float aa = fwidth(d) * 1.2;
            return 1.0 - smoothstep(w - aa, w + aa, abs(d));
          }
          void main() {
            float r = length(vP);
            if (r > uFront) discard;
            float ringRoad = stroke(r - ${(DISTRICT_RADIUS - ISLAND.district - 0.6).toFixed(3)}, 0.012);
            float line = ringRoad;
            float life = ringRoad * uAwake;
            float flow = 0.0;
            for (int i = 0; i < 5; i++) {
              float edge = stroke(length(vP - uCentres[i]) - uRadii[i] - 0.06, 0.01);
              line = max(line, edge);
              life = max(life, edge * uAlive[i]);
              if (i == 0) continue;
              // An avenue from the middle out to each place.
              vec2 dir = normalize(uCentres[i]);
              float along = dot(vP, dir);
              float off = dot(vP, vec2(-dir.y, dir.x));
              float avenue = stroke(off, 0.012) * step(uRadii[0] + 0.06, along) * step(along, length(uCentres[i]) - uRadii[i] - 0.06);
              line = max(line, avenue);
              float carrying = min(uAlive[0], uAlive[i]);
              life = max(life, avenue * carrying);
              flow = max(flow, avenue * carrying * pow(0.5 + 0.5 * sin(along * 3.0 - uTime * 3.2), 6.0));
            }
            float frontier = smoothstep(uFront - uBand, uFront, r);
            vec3 col = mix(uEtch, uAccent, max(life, frontier));
            col = mix(col, vec3(1.0, 0.8, 0.78), flow * 0.7);
            float alpha = line * mix(0.75, 1.0, max(life, frontier));
            float fog = 1.0 - exp(-${FOG_DENSITY * FOG_DENSITY} * vDepth * vDepth);
            gl_FragColor = vec4(mix(col, uFog, fog), alpha * (1.0 - fog));
          }
        `,
        transparent: true,
        depthWrite: false,
      }),
    );
    plan.rotation.x = -Math.PI / 2;
    plan.position.y = 0.006;
    plan.renderOrder = 1;
    this.group.add(plan);
    return uniforms;
  }

  private buildArcs(): void {
    for (let i = 0; i < CITY_NODES.length; i++) {
      for (let j = i + 1; j < CITY_NODES.length; j++) {
        const a = this.nodes[CITY_NODES[i]];
        const b = this.nodes[CITY_NODES[j]];
        const from = new THREE.Vector3(a.px, POST_HEIGHT, a.pz);
        const to = new THREE.Vector3(b.px, POST_HEIGHT, b.pz);
        const span = from.distanceTo(to);
        const apex = from.clone().lerp(to, 0.5).setY(POST_HEIGHT + 1.5 + span * 0.3);
        const curve = new THREE.QuadraticBezierCurve3(from, apex, to);
        const uniforms = {
          uDraw: { value: 0 },
          uFrom: { value: 0 },
          uTime: this.time,
          uFlow: { value: 1 },
          uLength: { value: curve.getLength() },
          uColor: { value: color(HEX.red) },
          uFog: { value: HORIZON },
        };
        const mesh = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 56, 0.014, 8),
          new THREE.ShaderMaterial({ uniforms, vertexShader: ARC_VERTEX, fragmentShader: ARC_FRAGMENT }),
        );
        mesh.visible = false;
        mesh.castShadow = true;
        this.group.add(mesh);
        this.arcs.push({ a: CITY_NODES[i], b: CITY_NODES[j], mesh, uniforms, want: 0 });
      }
    }
  }

  place(player: Vec2, yaw: number): void {
    // The middle of the city lands a few steps ahead, so the player stands inside it, on open floor.
    const cx = player.x - Math.sin(yaw) * AHEAD;
    const cz = player.z - Math.cos(yaw) * AHEAD;
    this.group.position.set(cx, 0, cz);
    this.group.rotation.y = yaw;
    this.group.updateMatrixWorld(true);
    this.reveal.origin.value.set(cx, 0, cz);
    this.obstacles.length = 0;
    this.world.clear();
    for (const node of CITY_NODES) {
      const n = this.nodes[node];
      const centre = new THREE.Vector3(n.cx, 0, n.cz).applyMatrix4(this.group.matrixWorld);
      const post = new THREE.Vector3(n.px, 0, n.pz).applyMatrix4(this.group.matrixWorld);
      const top = post.clone().setY(POST_HEIGHT);
      this.world.set(node, { post, top, centre });
      this.obstacles.push({ x: centre.x, z: centre.z, r: n.r + 0.05 }, { x: post.x, z: post.z, r: 0.14 });
    }
  }

  /** Where a node's post stands, in the world. Valid while the program is placed. */
  post(node: CityNode): THREE.Vector3 {
    return this.world.get(node)!.post;
  }

  /** The top of a node's post, where its thread is held. */
  top(node: CityNode): THREE.Vector3 {
    return this.world.get(node)!.top;
  }

  /** The middle of the city, in the world. */
  get centre(): THREE.Vector3 {
    return this.world.get('exchange')!.centre;
  }

  take(node: CityNode): void {
    this.carryingFrom = node;
  }

  drop(): void {
    this.carryingFrom = null;
  }

  /** Lands the carried thread on `node`. Returns what that did to the thread between the two. */
  connect(node: CityNode): 'added' | 'removed' | 'refused' {
    const from = this.carryingFrom;
    if (!from) return 'refused';
    const result = this.graph.toggle(from, node);
    if (result === 'refused') return result;
    const arc = this.arcs.find((a) => (a.a === from && a.b === node) || (a.a === node && a.b === from))!;
    arc.want = result === 'added' ? 1 : 0;
    // Draw the thread from the end it was carried from; take it away from the end it was touched at.
    arc.uniforms.uFrom.value = (result === 'added' ? arc.a === from : arc.a === node) ? 0 : 1;
    this.carryingFrom = null;
    return result;
  }

  /** Takes every thread away and empties the player's hand. */
  clearThreads(): void {
    this.graph.clear();
    this.carryingFrom = null;
    for (const arc of this.arcs) arc.want = 0;
  }

  onUnload(): void {
    this.clearThreads();
    this.strand.hide();
  }

  /** Puts the city back exactly as it first arrives, at once. */
  resetState(): void {
    this.clearThreads();
    this.awake = 0;
    this.alive.value.fill(0);
    for (const arc of this.arcs) {
      arc.uniforms.uDraw.value = 0;
      arc.mesh.visible = false;
    }
    this.strand.hide();
  }

  /** How alive a place is, 0..1 (eased). For sound. */
  life(): number {
    return this.alive.value.reduce((sum, v) => sum + v, 0) / CITY_NODES.length;
  }

  /** Whether the player is looking at a node's post: for click-to-walk. */
  pick(origin: THREE.Vector3, direction: THREE.Vector3): CityNode | null {
    let best: CityNode | null = null;
    let bestT = Infinity;
    const toCentre = new THREE.Vector3();
    for (const node of CITY_NODES) {
      const world = this.world.get(node);
      if (!world) continue;
      toCentre.copy(world.top).setY(POST_HEIGHT * 0.6).sub(origin);
      const t = toCentre.dot(direction);
      if (t <= 0) continue;
      const miss = Math.sqrt(Math.max(0, toCentre.lengthSq() - t * t));
      if (miss < 0.75 && t < bestT) {
        best = node;
        bestT = t;
      }
    }
    return best;
  }

  update(dt: number, time: number, presence: number, reducedMotion: boolean): void {
    this.time.value = reducedMotion ? time * 0.25 : time;
    const settled = presence >= 1;
    CITY_NODES.forEach((node, i) => {
      this.alive.value[i] = damp(this.alive.value[i], settled && this.graph.alive(node) ? 1 : 0, 3, dt);
      const bead = this.beads.get(node)!;
      const held = this.carryingFrom === node;
      bead.scale.setScalar(damp(bead.scale.x, held ? 0.001 : 1, 10, dt));
    });
    this.awake = damp(this.awake, settled && this.graph.allConnected ? 1 : 0, 1.6, dt);
    this.awakeUniform.value = this.awake;

    for (const arc of this.arcs) {
      const u = arc.uniforms.uDraw;
      u.value = Math.min(1, Math.max(0, u.value + (arc.want > u.value ? dt / 0.9 : -dt / 0.6)));
      arc.mesh.visible = u.value > 0.001;
      arc.uniforms.uFlow.value = reducedMotion ? 0 : 1;
    }

    const from = this.carryingFrom;
    if (from && this.camera) {
      // The held end rides a little below and to the right of the eye, like something carried.
      this.camera.getWorldDirection(this.handDir);
      this.handRight.crossVectors(this.handDir, this.camera.up).normalize();
      this.hand.copy(this.camera.position).addScaledVector(this.handDir, 0.6).addScaledVector(this.handRight, 0.2);
      this.hand.y -= 0.24;
      // The strand lives inside the city's group; give it points in the group's own space.
      const a = this.group.worldToLocal(this.top(from).clone());
      const b = this.group.worldToLocal(this.hand.clone());
      const eye = this.camera.position.clone();
      this.group.worldToLocal(eye);
      this.strandCamera.position.copy(eye);
      this.strand.update(a, b, this.strandCamera, time, !reducedMotion);
    } else {
      this.strand.hide();
    }
    void this.planUniforms;
  }

  private strandCamera = new THREE.Object3D() as unknown as THREE.Camera;
}
