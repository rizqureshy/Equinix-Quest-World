import * as THREE from 'three';
import type { Circle, Vec2 } from '../core/navigation';
import { HEX, color } from '../world/palette';
import { createReveal, revealMesh } from '../world/materialize';
import type { Program } from './Program';

const FRAMES = 11;
const SPACING = 3.4;
const FIRST = 4.2;
const HALF_SPAN = 2.75;
const HEIGHT = 4.7;
const POST = 0.5;
const DEPTH = 0.85;

/**
 * The Colonnade: a walk of plain white frames, receding. It has no purpose except to be
 * somewhere. It is the first thing Quinn loads, to show that things can be loaded at all.
 */
export class Colonnade implements Program {
  readonly id = 'colonnade';
  readonly title = 'The Colonnade';
  readonly description = 'A quiet walk of white frames. Nothing to solve; somewhere to stand.';
  readonly group = new THREE.Group();
  readonly reveal = createReveal(color(HEX.red), 1.5, 0.75);
  readonly reach = FIRST + FRAMES * SPACING + HEIGHT * 0.75 + 4;
  readonly obstacles: Circle[] = [];

  constructor() {
    const paper = new THREE.MeshStandardMaterial({ color: color(HEX.paper), roughness: 0.62 });
    const post = new THREE.BoxGeometry(POST, HEIGHT, DEPTH).translate(0, HEIGHT / 2, 0);
    const lintel = new THREE.BoxGeometry(HALF_SPAN * 2 + POST, POST, DEPTH).translate(0, HEIGHT + POST / 2, 0);
    for (let i = 0; i < FRAMES; i++) {
      const z = -(FIRST + i * SPACING);
      for (const side of [-1, 1]) {
        const mesh = revealMesh(new THREE.Mesh(post, paper), this.reveal);
        mesh.position.set(side * HALF_SPAN, 0, z);
        this.group.add(mesh);
      }
      const top = revealMesh(new THREE.Mesh(lintel, paper), this.reveal);
      top.position.z = z;
      this.group.add(top);
    }
  }

  place(player: Vec2, yaw: number): void {
    this.group.position.set(player.x, 0, player.z);
    this.group.rotation.y = yaw;
    this.reveal.origin.value.set(player.x, 0, player.z);
    this.group.updateMatrixWorld(true);
    this.obstacles.length = 0;
    const at = new THREE.Vector3();
    for (let i = 0; i < FRAMES; i++) {
      for (const side of [-1, 1]) {
        at.set(side * HALF_SPAN, 0, -(FIRST + i * SPACING)).applyMatrix4(this.group.matrixWorld);
        this.obstacles.push({ x: at.x, z: at.z, r: 0.42 });
      }
    }
  }

  update(): void {
    // Nothing moves here. That is rather the point of it.
  }
}
