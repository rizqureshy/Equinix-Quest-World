import * as THREE from 'three';
import { mulberry32 } from '../core/math';
import { createEnergyMaterial, tubeEnergyGeometry, type EnergyMaterial } from './energy';
import { ATMOSPHERE, BLANK, HEX, color } from './palette';

const TOWER_VERT = /* glsl */ `
  attribute vec3 aScale;
  attribute float aSeed;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec3 vObjNormal;
  varying vec3 vLocal;
  varying float vSeed;
  varying float vDepth;
  void main() {
    vLocal = position * aScale;
    vObjNormal = normal;
    vSeed = aSeed;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    vec4 mv = viewMatrix * wp;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const TOWER_FRAG = /* glsl */ `
  uniform vec3 uBase;
  uniform vec3 uFogColor;
  uniform vec3 uLightDir;
  uniform vec3 uWinA;
  uniform vec3 uWinB;
  uniform vec3 uAccent;
  uniform float uFogDensity;
  uniform float uAwakeRadius;
  uniform float uTime;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying vec3 vObjNormal;
  varying vec3 vLocal;
  varying float vSeed;
  varying float vDepth;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec3 n = normalize(vNormal);
    float lambert = max(dot(n, uLightDir), 0.0);
    vec3 col = uBase * (0.28 + 0.9 * lambert);

    // Windows on the four sides, on a regular grid in metres.
    float sideFace = step(abs(vObjNormal.y), 0.5);
    vec2 wuv = abs(vObjNormal.x) > 0.5 ? vec2(vLocal.z, vLocal.y) : vec2(vLocal.x, vLocal.y);
    vec2 grid = wuv / vec2(3.2, 4.4);
    vec2 cell = floor(grid);
    vec2 f = fract(grid);
    float win = step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.62);

    // The waking wave spreads outward from the Nexus.
    float dist = length(vWorld.xz);
    float awake = 1.0 - smoothstep(uAwakeRadius - 90.0, uAwakeRadius, dist);
    float chance = mix(0.012, 0.2, awake);
    float r = hash(cell + vSeed * 91.7);
    float on = step(1.0 - chance, r);
    float flicker = 0.85 + 0.15 * sin(uTime * (0.4 + r * 1.5) + r * 40.0);
    vec3 wc = mix(uWinA, uWinB, hash(cell.yx + vSeed * 3.1));
    wc = mix(wc, uAccent, step(0.9, hash(cell + vSeed * 7.7)) * awake);

    // Far away, individual windows are smaller than a pixel: blend to their average.
    float footprint = max(fwidth(grid.x), fwidth(grid.y));
    float lod = smoothstep(0.12, 0.5, footprint);
    float lit = mix(win * on * flicker, chance * 0.16, lod);
    col += wc * lit * sideFace * mix(0.45, 1.05, awake);

    float fog = 1.0 - exp(-uFogDensity * uFogDensity * vDepth * vDepth);
    col = mix(col, uFogColor, fog);
    gl_FragColor = vec4(col, 1.0);
  }
`;

interface Tower {
  x: number;
  z: number;
  top: number;
}

/** Where the plaza's gateway points: the reserved space for the Interconnection District. */
export const DISTRICT_DIRECTION = { x: 1, z: 0 };

/**
 * The implied city: instanced towers that surround and overshadow the plaza, a handful of
 * impossible floating monoliths, and the arcs of light that reach out when the Nexus wakes.
 * Nothing here is walkable; it exists to make the world feel larger than the playable area.
 */
export class Skyline {
  readonly group = new THREE.Group();
  private towerMat: THREE.ShaderMaterial;
  private arcMat: EnergyMaterial;
  private crowns: { mesh: THREE.Mesh; at: number }[] = [];
  private monolithMesh: THREE.InstancedMesh;
  private monolithBase: THREE.Matrix4[] = [];
  private beacon: THREE.Mesh;
  private farRingMat: THREE.MeshBasicMaterial;
  private readonly farRingColor = color(HEX.horizon).multiplyScalar(1.5);

  constructor(ringCenter: THREE.Vector3) {
    const rand = mulberry32(20261203);
    const towers: Tower[] = [];
    const mats: THREE.Matrix4[] = [];
    const scales: number[] = [];
    const seeds: number[] = [];
    const BASE_Y = -320;

    const addTower = (x: number, z: number, w: number, d: number, top: number, rotY: number): void => {
      const h = top - BASE_Y;
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, BASE_Y + h / 2, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
        new THREE.Vector3(w, h, d),
      );
      mats.push(m);
      scales.push(w, h, d);
      seeds.push(rand());
      towers.push({ x, z, top });
    };

    // The surrounding city. A clear corridor is left toward the district.
    let placed = 0;
    let guard = 0;
    while (placed < 250 && guard++ < 4000) {
      const a = rand() * Math.PI * 2;
      const r = 150 + Math.pow(rand(), 1.15) * 560;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const offAxis = Math.abs(Math.atan2(z, x));
      if (offAxis < 0.26 && r < 520) continue;
      const w = 14 + rand() * 26;
      const d = 14 + rand() * 26;
      // Nearer towers stay lower so the plaza keeps an open sky; the far city climbs.
      const reach = Math.min(1, Math.max(0, (r - 150) / 350));
      const top = -110 + Math.pow(rand(), 1.6) * (125 + reach * 250);
      addTower(x, z, w, d, top, rand() * Math.PI);
      placed++;
    }

    // A few slender spires stand closer in, for scale against the plaza.
    for (const [deg, r, top] of [
      [205, 215, 150],
      [118, 240, 185],
      [318, 230, 120],
      [62, 260, 165],
      [250, 290, 210],
    ]) {
      const a = (deg * Math.PI) / 180;
      addTower(Math.cos(a) * r, Math.sin(a) * r, 11, 11, top, a);
    }

    // The Interconnection District: a tight, distinct cluster in reserved space.
    const districtTops: Tower[] = [];
    for (let i = 0; i < 13; i++) {
      const x = 300 + rand() * 130;
      const z = (rand() - 0.5) * 120;
      const top = 10 + rand() * 110;
      addTower(x, z, 10 + rand() * 12, 10 + rand() * 12, top, 0);
      districtTops.push({ x, z, top });
    }

    const box = new THREE.BoxGeometry(1, 1, 1);
    this.towerMat = new THREE.ShaderMaterial({
      vertexShader: TOWER_VERT,
      fragmentShader: TOWER_FRAG,
      uniforms: {
        uBase: { value: color(HEX.graphite).multiplyScalar(0.55) },
        uFogColor: ATMOSPHERE.fogColor,
        uLightDir: { value: new THREE.Vector3(-0.4, 0.75, 0.3).normalize() },
        uWinA: { value: color(HEX.white) },
        uWinB: { value: color(HEX.blue) },
        uAccent: { value: color(HEX.crimson).multiplyScalar(1.6) },
        uFogDensity: ATMOSPHERE.fogDensity,
        uAwakeRadius: { value: 0 },
        uTime: { value: 0 },
      },
    });

    const towerMesh = this.buildInstanced(box, mats, scales, seeds);
    this.group.add(towerMesh);

    // Impossible architecture: vast slabs that simply hang in the air, slowly turning.
    const monoMats: THREE.Matrix4[] = [];
    const monoScales: number[] = [];
    const monoSeeds: number[] = [];
    const slabs: [number, number, number, number, number, number, number][] = [
      // x, y, z, w, h, d, tilt
      [-150, 120, -210, 34, 150, 12, 0.22],
      [190, 150, -260, 18, 200, 18, -0.12],
      [-260, 90, 60, 60, 22, 60, 0.35],
      [80, 170, 300, 26, 120, 10, -0.3],
    ];
    for (const [x, y, z, w, h, d, tilt] of slabs) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, rand() * Math.PI, tilt * 0.6));
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, h, d));
      monoMats.push(m);
      this.monolithBase.push(m.clone());
      monoScales.push(w, h, d);
      monoSeeds.push(rand());
    }
    this.monolithMesh = this.buildInstanced(box, monoMats, monoScales, monoSeeds);
    this.group.add(this.monolithMesh);

    // A colossal far ring on the horizon: an echo of the Nexus, hinting at other places like it.
    this.farRingMat = new THREE.MeshBasicMaterial({ color: this.farRingColor.clone(), fog: false });
    const farRing = new THREE.Mesh(new THREE.TorusGeometry(260, 5, 8, 120), this.farRingMat);
    farRing.position.set(-420, -40, -900);
    farRing.rotation.set(0.12, 0.5, 0.2);
    this.group.add(farRing);

    // Arcs from the Nexus ring to towers around the city, one per sector, plus the district.
    this.arcMat = createEnergyMaterial({ softEdge: false, intensity: 1.5, feather: 0.05 });
    const targets: Tower[] = [];
    const SECTORS = 9;
    for (let s = 0; s < SECTORS; s++) {
      const lo = (s / SECTORS) * Math.PI * 2 - Math.PI;
      const hi = ((s + 1) / SECTORS) * Math.PI * 2 - Math.PI;
      const candidates = towers.filter((t) => {
        const a = Math.atan2(t.z, t.x);
        const r = Math.hypot(t.x, t.z);
        return a >= lo && a < hi && r > 140 && r < 380 && t.top > 5;
      });
      candidates.sort((a, b) => b.top - a.top);
      if (candidates[0]) targets.push(candidates[0]);
    }
    const districtTarget = districtTops.reduce((a, b) => (b.top > a.top ? b : a));
    targets.push(districtTarget);

    const crownGeo = new THREE.SphereGeometry(2.6, 12, 8);
    const crownMat = new THREE.MeshBasicMaterial({ color: color(HEX.crimson).multiplyScalar(2.2), fog: false });
    targets.forEach((t, i) => {
      const end = new THREE.Vector3(t.x, t.top + 3, t.z);
      const mid = ringCenter.clone().lerp(end, 0.5);
      mid.y += ringCenter.distanceTo(end) * 0.22;
      const curve = new THREE.QuadraticBezierCurve3(ringCenter, mid, end);
      const delay = (i / targets.length) * 0.3;
      const geo = tubeEnergyGeometry(curve, 0.6, (f) => delay + f * 0.7, 56);
      // Hair-thin where it leaves the Nexus, thickening with distance so it stays visible far away.
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
      const length = curve.getLength();
      const centre = new THREE.Vector3();
      const v = new THREE.Vector3();
      for (let k = 0; k < pos.count; k++) {
        const f = Math.min(1, uv.getX(k) / length);
        curve.getPointAt(f, centre);
        v.fromBufferAttribute(pos, k).sub(centre).multiplyScalar(0.1 + 0.9 * Math.min(1, f * 1.6)).add(centre);
        pos.setXYZ(k, v.x, v.y, v.z);
      }
      const arc = new THREE.Mesh(geo, this.arcMat);
      arc.frustumCulled = false;
      this.group.add(arc);

      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.position.copy(end);
      crown.scale.setScalar(0);
      this.group.add(crown);
      this.crowns.push({ mesh: crown, at: delay + 0.7 });
    });

    // A tall beacon marks the district once the city is awake.
    this.beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 0.8, 190, 6, 1, true),
      new THREE.MeshBasicMaterial({
        color: color(HEX.crimson).multiplyScalar(1.4),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    this.beacon.position.set(districtTarget.x, districtTarget.top + 98, districtTarget.z);
    this.group.add(this.beacon);
  }

  private buildInstanced(geo: THREE.BufferGeometry, mats: THREE.Matrix4[], scales: number[], seeds: number[]): THREE.InstancedMesh {
    const g = geo.clone();
    g.setAttribute('aScale', new THREE.InstancedBufferAttribute(new Float32Array(scales), 3));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 1));
    const mesh = new THREE.InstancedMesh(g, this.towerMat, mats.length);
    mats.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** 0..1: how much of the far horizon is still unloaded white. */
  setBlank(blank: number): void {
    this.farRingMat.color.copy(this.farRingColor).lerp(BLANK, blank);
  }

  /**
   * @param arcs 0..1 progress of the arcs of light
   * @param awakeRadius metres from the Nexus that have woken
   * @param flow whether moving packets of light are shown (off for reduced motion)
   */
  update(time: number, drift: number, arcs: number, awakeRadius: number, beacon: number, flow: boolean): void {
    this.towerMat.uniforms.uTime.value = flow ? time : 0;
    this.towerMat.uniforms.uAwakeRadius.value = awakeRadius;
    this.arcMat.uniforms.uTime.value = time;
    this.arcMat.uniforms.uProgress.value = arcs;
    this.arcMat.uniforms.uFlow.value = flow ? 1 : 0;
    for (const crown of this.crowns) {
      const s = Math.min(1, Math.max(0, (arcs - crown.at) / 0.08));
      crown.mesh.scale.setScalar(s);
    }
    (this.beacon.material as THREE.MeshBasicMaterial).opacity = beacon * 0.5;

    // The monoliths turn almost imperceptibly.
    const spin = new THREE.Matrix4();
    this.monolithBase.forEach((base, i) => {
      spin.makeRotationY(drift * 0.01 * (i % 2 === 0 ? 1 : -1));
      this.monolithMesh.setMatrixAt(i, base.clone().multiply(spin));
    });
    this.monolithMesh.instanceMatrix.needsUpdate = true;
  }
}
