import type * as THREE from 'three';
import type { EventBus, WorldEvents } from '../core/EventBus';
import type { Circle, Vec2 } from '../core/navigation';
import type { Reveal } from '../world/materialize';

/** What a companion, a menu or a test may know about something that can be loaded. */
export interface ProgramInfo {
  id: string;
  title: string;
  /** One neutral sentence, safe to give to a companion as context. */
  description: string;
}

/**
 * Something Quinn can load into the Canvas and take away again: a place, an exercise,
 * a simulation. A program owns its objects and its behaviour; the host owns when it exists.
 */
export interface Program extends ProgramInfo {
  readonly group: THREE.Group;
  /** Everything in the program arrives on this one front. */
  readonly reveal: Reveal;
  /** Distance from the reveal origin at which all of it has arrived, in metres. */
  readonly reach: number;
  /**
   * The height this is best first seen from, 0 (eye level) to 1 (from above). The view rises
   * to it as the program arrives. Leave it out for a place that is meant to be walked through.
   */
  readonly viewHeight?: number;
  /** Things the player cannot walk through, in world coordinates. Valid after `place`. */
  readonly obstacles: Circle[];
  /** Sets the program down relative to the player. Called before every load. */
  place(player: Vec2, yaw: number): void;
  /** Called every frame while the program exists. `presence` is 0..1: how much of it has arrived. */
  update(dt: number, time: number, presence: number, reducedMotion: boolean): void;
  /** The program has fully arrived and may be used. */
  onReady?(): void;
  /** The program is about to be taken away, or the visit is being reset. */
  onUnload?(): void;
}

export type HostPhase = 'empty' | 'loading' | 'ready' | 'unloading';
export type HostRefusal = 'unknown_program' | 'busy' | 'already_loaded' | 'nothing_loaded';

const LOAD_SECONDS = 4.6;
const UNLOAD_SECONDS = 2.2;

/**
 * Loads and unloads programs, one at a time. Asking for a second program while one is
 * present swaps them: the first is taken away, then the second arrives.
 */
export class ProgramHost {
  phase: HostPhase = 'empty';
  /** The player's collision list. Kept current as programs come and go. */
  readonly obstacles: Circle[] = [];
  private programs = new Map<string, Program>();
  private current: Program | null = null;
  private queued: { program: Program; player: Vec2; yaw: number } | null = null;
  private progress = 0;

  constructor(
    private scene: THREE.Scene,
    private bus: EventBus<WorldEvents>,
    programs: Program[],
  ) {
    for (const p of programs) this.programs.set(p.id, p);
  }

  list(): ProgramInfo[] {
    return [...this.programs.values()].map(({ id, title, description }) => ({ id, title, description }));
  }

  has(id: unknown): id is string {
    return typeof id === 'string' && this.programs.has(id);
  }

  get loaded(): Program | null {
    return this.current;
  }

  /** The id of the program that is present and usable, or null. */
  get readyId(): string | null {
    return this.phase === 'ready' && this.current ? this.current.id : null;
  }

  /** True while something is arriving, leaving, or waiting its turn. */
  get busy(): boolean {
    return this.phase === 'loading' || this.phase === 'unloading';
  }

  /** True when the program now leaving is being replaced by another. */
  get swapping(): boolean {
    return this.queued !== null;
  }

  /** How much of the current program is present, 0..1. */
  get presence(): number {
    return this.current ? this.progress : 0;
  }

  load(id: string, player: Vec2, yaw: number): HostRefusal | null {
    const program = this.programs.get(id);
    if (!program) return 'unknown_program';
    if (this.busy) return 'busy';
    if (this.current === program) return 'already_loaded';
    if (this.current) {
      this.queued = { program, player: { ...player }, yaw };
      this.beginUnload();
    } else {
      this.beginLoad(program, player, yaw);
    }
    return null;
  }

  unload(): HostRefusal | null {
    if (this.busy) return 'busy';
    if (!this.current) return 'nothing_loaded';
    this.beginUnload();
    return null;
  }

  /** Removes everything at once, without ceremony. For leaving and for tests. */
  reset(): void {
    this.queued = null;
    if (this.current) this.remove(this.current);
    this.phase = 'empty';
  }

  private beginLoad(program: Program, player: Vec2, yaw: number): void {
    program.place(player, yaw);
    program.reveal.front.value = 0;
    this.current = program;
    this.progress = 0;
    this.scene.add(program.group);
    this.obstacles.push(...program.obstacles);
    this.phase = 'loading';
    this.bus.emit('program', { id: program.id, phase: 'loading' });
  }

  private beginUnload(): void {
    const program = this.current!;
    program.onUnload?.();
    this.phase = 'unloading';
    this.bus.emit('program', { id: program.id, phase: 'unloading' });
  }

  private remove(program: Program): void {
    program.onUnload?.();
    this.scene.remove(program.group);
    this.obstacles.length = 0;
    program.reveal.front.value = 0;
    this.current = null;
    this.progress = 0;
    this.bus.emit('program', { id: program.id, phase: 'gone' });
  }

  update(dt: number, time: number, reducedMotion: boolean): void {
    const program = this.current;
    if (!program) return;
    if (this.phase === 'loading') {
      this.progress = Math.min(1, this.progress + dt / LOAD_SECONDS);
      if (this.progress >= 1) {
        this.phase = 'ready';
        program.onReady?.();
        this.bus.emit('program', { id: program.id, phase: 'ready' });
      }
    } else if (this.phase === 'unloading') {
      this.progress = Math.max(0, this.progress - dt / UNLOAD_SECONDS);
      if (this.progress <= 0) {
        this.scene.remove(program.group);
        this.obstacles.length = 0;
        this.current = null;
        this.phase = 'empty';
        this.bus.emit('program', { id: program.id, phase: 'gone' });
        const next = this.queued;
        this.queued = null;
        if (next) this.beginLoad(next.program, next.player, next.yaw);
        return;
      }
    }
    // Ease the front so things neither snap in nor crawl. Once ready it sits well past everything.
    const eased = this.progress * this.progress * (3 - 2 * this.progress);
    program.reveal.front.value = this.phase === 'ready' ? program.reach + 1000 : eased * program.reach;
    program.update(dt, time, this.progress, reducedMotion);
  }
}
