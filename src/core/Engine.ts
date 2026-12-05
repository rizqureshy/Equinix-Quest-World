import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export type QualityTier = 'high' | 'medium' | 'low';
export type QualitySetting = QualityTier | 'auto';

const TIERS: QualityTier[] = ['high', 'medium', 'low'];

/**
 * The final grade, applied after tone mapping: the faintest vignette, and a trace of grain
 * that hides banding in the long white gradients.
 */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignette: { value: 0.07 },
    uGrain: { value: 0.012 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;
    varying vec2 vUv;
    float hash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 q = (vUv - 0.5) * vec2(1.0, 0.84);
      float centre = smoothstep(0.82, 0.22, length(q));
      c.rgb *= mix(1.0 - uVignette, 1.0, centre);
      float n = hash(gl_FragCoord.xy + fract(uTime) * 517.0) - 0.5;
      c.rgb += n * uGrain;
      gl_FragColor = c;
    }
  `,
};

/**
 * Renderer, camera, frame loop and adaptive quality.
 * Quality steps down (never up) when measured frame times are poor, so ordinary laptops
 * settle on something smooth without a settings screen.
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
  tier: QualityTier;
  /** Smoothed frames per second, for diagnostics. */
  fps = 60;

  /** When true the film grain holds still. Set for reduced motion. */
  stillGrain = false;

  private composer!: EffectComposer;
  private grade: ShaderPass | null = null;
  private preRenderers: ((renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) => void)[] = [];
  private tierListeners: ((tier: QualityTier) => void)[] = [];
  private scene: THREE.Scene | null = null;
  private running = false;
  private last = 0;
  private elapsed = 0;
  private sampleTime = 0;
  private sampleFrames = 0;
  private warmup = 3;
  private readonly adaptive: boolean;
  private updaters: ((dt: number, time: number) => void)[] = [];

  constructor(
    private container: HTMLElement,
    quality: QualitySetting = 'auto',
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    // Neutral tone mapping keeps white white and red red; filmic curves grey both.
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Shadows are drawn once per frame, not once per view (the floor's mirror image is a second view).
    this.renderer.shadowMap.autoUpdate = false;
    // Count draw calls across all post-processing passes, not just the last one.
    this.renderer.info.autoReset = false;
    this.canvas = this.renderer.domElement;
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('aria-label', 'QuestWorld: a three-dimensional view of an open white space');
    container.appendChild(this.canvas);

    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 3000);
    this.camera.rotation.order = 'YXZ';

    this.adaptive = quality === 'auto';
    this.tier = quality === 'auto' ? 'high' : quality;
    window.addEventListener('resize', () => this.resize());
  }

  setScene(scene: THREE.Scene): void {
    this.scene = scene;
    this.buildComposer();
  }

  onUpdate(fn: (dt: number, time: number) => void): void {
    this.updaters.push(fn);
  }

  /** Runs after the simulation and before the main render: for reflections and other extra views. */
  onBeforeRender(fn: (renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) => void): void {
    this.preRenderers.push(fn);
  }

  /** Called now and whenever adaptive quality changes tier. */
  onTier(fn: (tier: QualityTier) => void): void {
    this.tierListeners.push(fn);
    fn(this.tier);
  }

  get time(): number {
    return this.elapsed;
  }

  get viewportHeight(): number {
    return this.container.clientHeight * this.renderer.getPixelRatio();
  }

  private pixelRatioFor(tier: QualityTier): number {
    const device = window.devicePixelRatio || 1;
    return tier === 'high' ? Math.min(device, 2) : tier === 'medium' ? Math.min(device, 1.25) : 1;
  }

  private viewShift = 0;
  private shiftFor = '';

  /**
   * Slides the whole picture up by a number of pixels without changing what is in it, so
   * that something low in the view is not left behind the captions.
   */
  setViewShift(pixels: number): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const shift = Math.round(pixels);
    const key = `${w}x${h}:${shift}`;
    if (key === this.shiftFor) return;
    this.shiftFor = key;
    this.viewShift = shift;
    if (shift === 0) this.camera.clearViewOffset();
    else this.camera.setViewOffset(w, h, 0, shift, w, h);
  }

  private buildComposer(): void {
    if (!this.scene) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const ratio = this.pixelRatioFor(this.tier);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.shiftFor = '';
    this.setViewShift(this.viewShift);

    this.composer?.dispose();
    const target = new THREE.WebGLRenderTarget(w * ratio, h * ratio, {
      type: THREE.HalfFloatType,
      samples: this.tier === 'low' ? 2 : 4,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.grade = null;
    this.composer.addPass(new OutputPass());
    if (this.tier !== 'low') {
      this.grade = new ShaderPass(GradeShader);
      this.composer.addPass(this.grade);
    }
  }

  private resize(): void {
    this.buildComposer();
  }

  setQuality(tier: QualityTier): void {
    if (tier === this.tier) return;
    this.tier = tier;
    this.buildComposer();
    for (const fn of this.tierListeners) fn(tier);
  }

  /**
   * Holds the world's clock still while it goes on being drawn. For capturing a film one
   * frame at a time, where every frame must be exactly as far apart as the last.
   */
  held = false;

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private frame(): void {
    const now = performance.now();
    const rawDt = (now - this.last) / 1000;
    this.last = now;
    // Clamp so a background tab or a hitch never becomes a giant simulation step. Held still,
    // the picture is drawn but no time passes: whoever holds it steps the world themselves.
    const dt = this.held ? 0 : Math.min(rawDt, 0.05);
    this.elapsed += dt;
    for (const fn of this.updaters) fn(dt, this.elapsed);
    this.renderer.info.reset();
    if (this.grade && !this.stillGrain) this.grade.uniforms.uTime.value = this.elapsed;
    this.renderer.shadowMap.needsUpdate = true;
    for (const fn of this.preRenderers) fn(this.renderer, this.camera);
    this.composer.render(dt);
    this.measure(rawDt);
  }

  private measure(rawDt: number): void {
    // A hidden tab or a one-off hitch says nothing about what this device can render.
    if (rawDt > 0.25) return;
    if (this.warmup > 0) {
      this.warmup -= rawDt;
      return;
    }
    this.sampleTime += rawDt;
    this.sampleFrames++;
    if (this.sampleTime < 2) return;
    const avg = this.sampleTime / this.sampleFrames;
    this.fps = 1 / avg;
    this.sampleTime = 0;
    this.sampleFrames = 0;
    if (this.adaptive && avg > 1 / 32) {
      const next = TIERS[TIERS.indexOf(this.tier) + 1];
      if (next) {
        this.setQuality(next);
        this.warmup = 2;
      }
    }
  }
}
