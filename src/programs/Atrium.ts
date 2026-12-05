import * as THREE from 'three';
import type { Circle, Vec2 } from '../core/navigation';
import { HEX, color } from '../world/palette';
import { createReveal, revealMesh } from '../world/materialize';
import type { Program } from './Program';

/** The things this place can do, in the order Quinn shows them. */
export const STOP_IDS = ['simulation', 'film', 'library', 'conversation', 'window', 'trail'] as const;
export type StopId = (typeof STOP_IDS)[number];

export const isStop = (id: unknown): id is StopId => typeof id === 'string' && (STOP_IDS as readonly string[]).includes(id);

/** Far enough, and close enough together, that all six fit in one look on a wide screen. */
const RADIUS = 12;
const SPREAD = (64 * Math.PI) / 180;
const PLINTH = 0.9;
const PLINTH_R = 0.78;
/** Height of the middle of each emblem, which is where its name sits and where a click lands. */
const EMBLEM_Y = PLINTH + 0.95;

/**
 * The Atrium: six plinths in an arc, each carrying a small emblem of one thing QuestWorld can
 * do. It holds no rules and no content: the tour decides what each stop shows. This is only
 * the place where they stand.
 */
export class Atrium implements Program {
  readonly id = 'atrium';
  readonly title = 'The Atrium';
  readonly description = 'Six plinths in an arc, one for each thing this place can do: a simulation, a film, things to take away, a conversation, a window and a trail.';
  readonly group = new THREE.Group();
  readonly reveal = createReveal(color(HEX.red), 1.4, 0.7);
  readonly reach = RADIUS + 5;
  readonly obstacles: Circle[] = [];

  /** The stop the tour has open, which is marked in the world as well as on the panel. */
  active: StopId | null = null;

  private emblems = new Map<StopId, THREE.Group>();
  private rings = new Map<StopId, THREE.Mesh>();
  private anchors = new Map<StopId, THREE.Vector3>();
  private lift = new Map<StopId, number>();

  constructor() {
    const paper = new THREE.MeshStandardMaterial({ color: color(HEX.paper), roughness: 0.6 });
    const red = new THREE.MeshStandardMaterial({ color: color(HEX.red), roughness: 0.5 });
    const plinth = new THREE.CylinderGeometry(PLINTH_R, PLINTH_R * 1.06, PLINTH, 40).translate(0, PLINTH / 2, 0);
    const ringShape = new THREE.TorusGeometry(PLINTH_R + 0.16, 0.022, 8, 64).rotateX(Math.PI / 2);

    STOP_IDS.forEach((id, i) => {
      const t = i / (STOP_IDS.length - 1) - 0.5;
      const angle = t * SPREAD;
      const stop = new THREE.Group();
      stop.position.set(Math.sin(angle) * RADIUS, 0, -Math.cos(angle) * RADIUS);
      // Each stop faces the middle of the arc, where the visitor arrives.
      stop.rotation.y = -angle;
      stop.add(revealMesh(new THREE.Mesh(plinth, paper), this.reveal));

      // A ring on the floor says which stop is open. It is a shape, not only a colour.
      const ring = revealMesh(new THREE.Mesh(ringShape, red), this.reveal);
      ring.position.y = 0.03;
      ring.visible = false;
      stop.add(ring);
      this.rings.set(id, ring);

      const emblem = new THREE.Group();
      emblem.position.y = EMBLEM_Y;
      for (const mesh of this.build(id, paper, red)) emblem.add(revealMesh(mesh, this.reveal));
      stop.add(emblem);
      this.emblems.set(id, emblem);
      this.lift.set(id, 0);
      this.anchors.set(id, new THREE.Vector3());
      this.group.add(stop);
    });
  }

  /** The emblem for one stop: a few plain white forms and a single red part. */
  private build(id: StopId, paper: THREE.Material, red: THREE.Material): THREE.Mesh[] {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = paper): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y, z);
      return mesh;
    };
    if (id === 'simulation') {
      // A city, small enough to hold: a handful of blocks and one line between two of them.
      const heights = [0.5, 0.95, 0.35, 0.7, 0.28, 0.55];
      const list = heights.map((h, i) => box(0.2, h, 0.2, -0.5 + (i % 3) * 0.5, -0.6 + h / 2, i < 3 ? -0.18 : 0.22));
      const line = box(1.0, 0.03, 0.03, 0, 0.42, -0.18, red);
      return [box(1.5, 0.05, 0.9, 0, -0.62, 0), ...list, line];
    }
    if (id === 'film') {
      // A screen on a stand, with the mark that means "play".
      const play = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 3).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2), red);
      play.position.set(0, 0.12, 0.05);
      return [box(1.5, 0.86, 0.06, 0, 0.12, 0), box(0.06, 0.4, 0.06, 0, -0.48, 0), box(0.5, 0.04, 0.3, 0, -0.68, 0), play];
    }
    if (id === 'library') {
      // Sheets, fanned, as if just set down.
      const sheets = [-0.32, 0, 0.32].map((x, i) => {
        const sheet = box(0.6, 0.82, 0.025, x, 0.02 + i * 0.03, i * 0.05);
        sheet.rotation.z = (1 - i) * 0.16;
        return sheet;
      });
      return [...sheets, box(0.36, 0.035, 0.03, 0.32, 0.26, 0.13, red), box(0.36, 0.02, 0.03, 0.32, 0.14, 0.13), box(0.3, 0.02, 0.03, 0.29, 0.06, 0.13)];
    }
    if (id === 'conversation') {
      // Two forms, turned towards each other.
      const body = (x: number, m: THREE.Material): THREE.Mesh[] => {
        const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.5, 6, 16), m);
        torso.position.set(x, -0.2, 0);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), m);
        head.position.set(x, 0.42, 0);
        return [torso, head];
      };
      return [...body(-0.42, paper), ...body(0.42, paper), box(0.34, 0.03, 0.03, 0, 0.42, 0, red)];
    }
    if (id === 'window') {
      // An open frame: you can see the white through it.
      return [box(1.4, 0.07, 0.07, 0, 0.6, 0), box(1.4, 0.07, 0.07, 0, -0.42, 0), box(0.07, 1.02, 0.07, -0.67, 0.09, 0), box(0.07, 1.02, 0.07, 0.67, 0.09, 0), box(1.27, 0.12, 0.05, 0, 0.5, 0, red)];
    }
    // The trail: stepping stones that rise, the last one marked.
    const steps = [0, 1, 2, 3, 4].map((i) => {
      const step = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.05, 24), i === 4 ? red : paper);
      step.position.set(-0.6 + i * 0.3, -0.55 + i * 0.24, Math.sin(i * 1.1) * 0.16);
      return step;
    });
    return steps;
  }

  place(player: Vec2, yaw: number): void {
    this.group.position.set(player.x, 0, player.z);
    this.group.rotation.y = yaw;
    this.reveal.origin.value.set(player.x, 0, player.z);
    this.group.updateMatrixWorld(true);
    this.obstacles.length = 0;
    const at = new THREE.Vector3();
    for (const id of STOP_IDS) {
      const stop = this.emblems.get(id)!.parent!;
      at.setFromMatrixPosition(stop.matrixWorld);
      this.obstacles.push({ x: at.x, z: at.z, r: PLINTH_R + 0.25 });
      this.anchors.get(id)!.set(at.x, EMBLEM_Y, at.z);
    }
  }

  /** The middle of a stop's emblem, in world coordinates. Valid after `place`. */
  anchor(id: StopId): THREE.Vector3 {
    return this.anchors.get(id)!;
  }

  /** Which stop a ray from the eye lands on, if any. */
  pick(origin: THREE.Vector3, direction: THREE.Vector3): StopId | null {
    const ray = new THREE.Ray(origin, direction);
    const sphere = new THREE.Sphere();
    let best: StopId | null = null;
    let nearest = Infinity;
    for (const id of STOP_IDS) {
      const a = this.anchors.get(id)!;
      // One sphere takes in the plinth and the emblem, so the whole stop can be clicked.
      sphere.set(new THREE.Vector3(a.x, EMBLEM_Y * 0.62, a.z), 1.35);
      const hit = ray.intersectSphere(sphere, new THREE.Vector3());
      if (!hit) continue;
      const d = hit.distanceToSquared(origin);
      if (d < nearest) {
        nearest = d;
        best = id;
      }
    }
    return best;
  }

  onUnload(): void {
    this.active = null;
  }

  update(dt: number, time: number, _presence: number, reducedMotion: boolean): void {
    for (const id of STOP_IDS) {
      const emblem = this.emblems.get(id)!;
      const open = this.active === id;
      const want = open ? 1 : 0;
      const now = this.lift.get(id)!;
      const next = reducedMotion ? want : now + (want - now) * (1 - Math.exp(-5 * dt));
      this.lift.set(id, next);
      // The open stop rises a little and turns slowly, so it can be told apart at a glance.
      emblem.position.y = EMBLEM_Y + next * 0.22;
      emblem.rotation.y = reducedMotion ? 0 : next * Math.sin(time * 0.6) * 0.35;
      this.rings.get(id)!.visible = open;
    }
  }
}
