import * as THREE from 'three';
import type { Vec2 } from '../core/navigation';
import { PlanarReflection } from './PlanarReflection';
import { FOG_DENSITY, HEX, HORIZON, ZENITH, color } from './palette';

const SUN_DIRECTION = new THREE.Vector3(-0.6, 0.66, 0.45).normalize();
const SHADOW_REACH = 30;
const MAX_PULSES = 3;

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position.z = gl_Position.w;
  }
`;

/**
 * The Canvas: the permanent reality of QuestWorld. An endless white floor under an endless
 * pale sky, lit like a photographer's studio, with nothing in it until something is asked for.
 *
 * Everything that loads here stands on this floor, casts a soft shadow on it and shows
 * faintly in it. The floor can also carry a pulse: a ring of red light travelling outward,
 * the mark of reality being changed.
 */
export class Canvas {
  readonly scene = new THREE.Scene();
  readonly floor: THREE.Mesh;

  private sun: THREE.DirectionalLight;
  private reflection = new PlanarReflection();
  private floorUniforms = {
    tReflection: { value: null as THREE.Texture | null },
    uReflMatrix: { value: new THREE.Matrix4() },
    uReflStrength: { value: 0 },
    uJoint: { value: color(HEX.etch) },
    uAccent: { value: color(HEX.red) },
    /** x, z, radius, strength for each travelling ring. */
    uPulses: { value: Array.from({ length: MAX_PULSES }, () => new THREE.Vector4(0, 0, 0, 0)) },
  };
  private pulses: { x: number; z: number; age: number; speed: number; reach: number }[] = [];
  private hidden: THREE.Object3D[];

  constructor() {
    this.scene.background = HORIZON.clone();
    this.scene.fog = new THREE.FogExp2(HORIZON.clone(), FOG_DENSITY);

    // The sky: nearly white at the horizon so the floor has no edge, a little cooler overhead.
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: { uHorizon: { value: HORIZON }, uZenith: { value: ZENITH } },
        vertexShader: SKY_VERTEX,
        fragmentShader: /* glsl */ `
          uniform vec3 uHorizon;
          uniform vec3 uZenith;
          varying vec3 vDir;
          void main() {
            float up = clamp(vDir.y, 0.0, 1.0);
            gl_FragColor = vec4(mix(uHorizon, uZenith, pow(up, 0.75)), 1.0);
          }
        `,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    sky.scale.setScalar(2000);
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    this.scene.add(sky);

    // One soft sun. Shadows are what give white things their shape.
    this.sun = new THREE.DirectionalLight(0xfffaf2, 2.05);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -SHADOW_REACH;
    cam.right = cam.top = SHADOW_REACH;
    cam.near = 1;
    cam.far = 160;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 4.5;
    this.scene.add(this.sun, this.sun.target);
    this.setFocus({ x: 0, z: 0 });

    const floorMat = new THREE.MeshStandardMaterial({ color: color(HEX.paper), roughness: 0.38, metalness: 0 });
    this.installFloorShader(floorMat);
    // Two very large triangles, so that no vertex is ever near the player. (A fan with its
    // centre under the camera is degenerate when the gaze is perfectly level.)
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600), floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    this.hidden = [this.floor];
  }

  /**
   * Builds the studio the world is lit by: bright overhead, a soft key where the sun is,
   * and a thin dark line at the horizon so that polished metal has something to show.
   */
  attachEnvironment(renderer: THREE.WebGLRenderer): void {
    const studio = new THREE.Scene();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(10, 48, 24),
      new THREE.ShaderMaterial({
        uniforms: { uSun: { value: SUN_DIRECTION } },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uSun;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float v = mix(0.5, 0.82, smoothstep(-0.3, 0.8, d.y));
            v += 2.4 * smoothstep(0.86, 0.97, dot(d, uSun));
            v *= 1.0 - 0.5 * (smoothstep(-0.07, -0.02, d.y) - smoothstep(0.02, 0.07, d.y));
            gl_FragColor = vec4(vec3(v) * vec3(1.0, 1.0, 1.02), 1.0);
          }
        `,
        side: THREE.BackSide,
      }),
    );
    studio.add(dome);
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pmrem.fromScene(studio, 0.02).texture;
    this.scene.environmentIntensity = 0.74;
    pmrem.dispose();
    dome.geometry.dispose();
  }

  /** Objects that must not appear in the floor's mirror image (besides the floor itself). */
  hideFromReflection(object: THREE.Object3D): void {
    this.hidden.push(object);
  }

  /** Keeps the soft shadows centred on where the player is. */
  setFocus(at: Vec2): void {
    // Snap to whole shadow texels so that shadows do not shimmer as the player walks.
    const texel = (SHADOW_REACH * 2) / this.sun.shadow.mapSize.x;
    const x = Math.round(at.x / texel) * texel;
    const z = Math.round(at.z / texel) * texel;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x, 0, z).addScaledVector(SUN_DIRECTION, 80);
  }

  /** A ring of red light on the floor, travelling outward from a point: reality being changed. */
  pulse(at: Vec2, reach = 26, speed = 9): void {
    if (this.pulses.length >= MAX_PULSES) this.pulses.shift();
    this.pulses.push({ x: at.x, z: at.z, age: 0, speed, reach });
  }

  setQuality(tier: 'high' | 'medium' | 'low'): void {
    this.reflection.scale = tier === 'high' ? 0.5 : tier === 'medium' ? 0.35 : 0;
    const size = tier === 'low' ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  update(dt: number, focus: Vec2): void {
    this.setFocus(focus);
    this.pulses = this.pulses.filter((p) => p.age * p.speed < p.reach);
    const slots = this.floorUniforms.uPulses.value;
    for (let i = 0; i < MAX_PULSES; i++) {
      const p = this.pulses[i];
      if (!p) {
        slots[i].set(0, 0, 0, 0);
        continue;
      }
      p.age += dt;
      const radius = p.age * p.speed;
      const life = radius / p.reach;
      slots[i].set(p.x, p.z, radius, Math.min(1, life * 6) * (1 - life) * (1 - life));
    }
  }

  /** Renders the floor's mirror image for this frame. Call after update and before the main render. */
  renderReflection(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void {
    const drawn = this.reflection.render(renderer, this.scene, camera, this.hidden);
    this.floorUniforms.tReflection.value = drawn ? this.reflection.target.texture : null;
    this.floorUniforms.uReflStrength.value = drawn ? 1 : 0;
    if (drawn) this.floorUniforms.uReflMatrix.value.copy(this.reflection.textureMatrix);
  }

  private installFloorShader(mat: THREE.MeshStandardMaterial): void {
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
          uniform vec3 uJoint;
          uniform vec3 uAccent;
          uniform vec4 uPulses[${MAX_PULSES}];
          varying vec4 vReflUv;
          varying vec3 vFloorWorld;
          float floorLine(float coord, float spacing, float width) {
            float d = abs(fract(coord / spacing - 0.5) - 0.5) * spacing;
            float aa = fwidth(coord) * 1.2;
            return 1.0 - smoothstep(width - aa, width + aa, d);
          }`,
        )
        .replace(
          '#include <opaque_fragment>',
          /* glsl */ `
          float floorDist = length(vViewPosition);
          float facing = saturate(dot(normalize(vViewPosition), normal));
          // Fine joints between large slabs: just enough to feel distance and movement.
          float joints = max(floorLine(vFloorWorld.x, 4.0, 0.006), floorLine(vFloorWorld.z, 4.0, 0.006));
          joints *= exp(-floorDist * 0.035) * smoothstep(0.03, 0.2, facing);
          outgoingLight = mix(outgoingLight, outgoingLight * uJoint, joints * 0.7);
          if (uReflStrength > 0.0) {
            // A honed floor: things show in it faintly, more so at a glancing angle.
            vec3 mirror = textureLod(tReflection, vReflUv.xy / vReflUv.w, 1.6).rgb;
            float fresnel = 0.1 + 0.5 * pow(1.0 - facing, 3.0);
            outgoingLight = mix(outgoingLight, mirror, fresnel * uReflStrength);
          }
          for (int i = 0; i < ${MAX_PULSES}; i++) {
            vec4 p = uPulses[i];
            if (p.w <= 0.0) continue;
            float d = distance(vFloorWorld.xz, p.xy) - p.z;
            float ring = smoothstep(0.09, 0.0, abs(d)) + 0.22 * smoothstep(-2.6, 0.0, d) * step(d, 0.0);
            outgoingLight = mix(outgoingLight, uAccent, saturate(ring) * p.w);
          }
          #include <opaque_fragment>`,
        );
    };
  }
}
