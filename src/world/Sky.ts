import * as THREE from 'three';
import { mulberry32 } from '../core/math';
import { BLANK, HEX, color } from './palette';

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uAbyss;
  uniform vec3 uWarmColor;
  uniform float uWarm;
  uniform float uBlank;
  uniform vec3 uBlankColor;
  varying vec3 vDir;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.5, h));
    col = mix(col, uAbyss, smoothstep(0.0, -0.3, h));
    float band = exp(-abs(h) * 8.0);
    col += uHorizon * band * 0.45;
    // The waking city warms the horizon; the sky above stays cold.
    col += uWarmColor * (band * 0.2 + exp(-abs(h + 0.05) * 4.0) * 0.045) * uWarm;
    // Sparse, steady points of light high in the dome.
    vec2 uv = vec2(atan(d.z, d.x), asin(clamp(h, -1.0, 1.0))) * 70.0;
    vec2 cell = floor(uv);
    float star = step(0.988, hash(cell)) * smoothstep(0.16, 0.0, length(fract(uv) - 0.5));
    col += vec3(0.75, 0.85, 1.0) * star * smoothstep(0.08, 0.45, h) * (0.35 + 0.65 * hash(cell + 3.7));
    // The Threshold: nothing loaded yet, so the sky is plain white.
    col = mix(col, uBlankColor, uBlank);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Sky dome, drifting motes of light, and an environment map derived from the sky itself. */
export class Sky {
  readonly group = new THREE.Group();
  private skyMat: THREE.ShaderMaterial;
  private motesMat: THREE.ShaderMaterial;

  constructor() {
    this.skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        uTop: { value: color(0x05080f) },
        uHorizon: { value: color(HEX.horizon) },
        uAbyss: { value: color(0x070b14) },
        uWarmColor: { value: color(HEX.crimson) },
        uWarm: { value: 0 },
        uBlank: { value: 0 },
        uBlankColor: { value: BLANK },
      },
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), this.skyMat);
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    this.group.add(dome);

    this.motesMat = this.createMotes();
  }

  /** Bakes the dark sky into a small environment map so metal picks up the horizon glow. */
  createEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
    const scene = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), this.skyMat);
    dome.frustumCulled = false;
    scene.add(dome);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = pmrem.fromScene(scene, 0.02);
    pmrem.dispose();
    return target.texture;
  }

  private createMotes(): THREE.ShaderMaterial {
    const COUNT = 900;
    const rand = mulberry32(7);
    const positions = new Float32Array(COUNT * 3);
    const seeds = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      const a = rand() * Math.PI * 2;
      const r = 4 + Math.sqrt(rand()) * 85;
      positions.set([Math.cos(a) * r, rand() * 60, Math.sin(a) * r], i * 3);
      seeds[i] = rand();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uDrift: { value: 0 },
        uTime: { value: 0 },
        uAwake: { value: 0 },
        uScale: { value: 600 },
        uVeil: { value: 1 },
        uCool: { value: color(HEX.blue) },
        uWarm: { value: color(HEX.crimson) },
      },
      vertexShader: /* glsl */ `
        attribute float aSeed;
        uniform float uDrift;
        uniform float uTime;
        uniform float uAwake;
        uniform float uScale;
        varying float vSeed;
        varying float vAlpha;
        void main() {
          vSeed = aSeed;
          vec3 p = position;
          p.y = mod(p.y + uDrift * (0.25 + aSeed * 0.6), 60.0) - 8.0;
          p.x += sin(uDrift * 0.2 + aSeed * 40.0) * 0.8;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float twinkle = 0.6 + 0.4 * sin(uTime * (0.6 + aSeed) + aSeed * 60.0);
          vAlpha = twinkle * mix(0.22, 0.85, uAwake) * smoothstep(110.0, 30.0, -mv.z) * smoothstep(0.4, 2.5, -mv.z);
          gl_PointSize = uScale * (0.035 + aSeed * 0.05) / max(-mv.z, 0.1);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uCool;
        uniform vec3 uWarm;
        uniform float uAwake;
        uniform float uVeil;
        varying float vSeed;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          vec3 c = mix(uCool, uWarm, step(0.55, vSeed) * uAwake);
          gl_FragColor = vec4(c * a * a * vAlpha * 1.6 * uVeil, 1.0);
        }
      `,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.group.add(points);
    return mat;
  }

  /** `awake` 0..1 how alive the city is; `drift` accumulated motion time (frozen for reduced motion). */
  update(time: number, drift: number, awake: number, warm: number, viewportHeight: number, blank = 0): void {
    this.skyMat.uniforms.uWarm.value = warm;
    this.skyMat.uniforms.uBlank.value = blank;
    this.motesMat.uniforms.uVeil.value = (1 - blank) * (1 - blank);
    this.motesMat.uniforms.uTime.value = time;
    this.motesMat.uniforms.uDrift.value = drift;
    this.motesMat.uniforms.uAwake.value = awake;
    this.motesMat.uniforms.uScale.value = viewportHeight;
  }
}
