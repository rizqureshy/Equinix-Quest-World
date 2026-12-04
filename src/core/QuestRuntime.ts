import type { EventBus, WorldEvents } from './EventBus';

/** What Quinn may do alongside a hint. Targets are entity ids declared in the manifest. */
export interface HintAction {
  type: 'lead' | 'highlight' | 'path';
  target: string;
}

export interface HintDef {
  text: string;
  action?: HintAction;
}

export interface QuestStateDef {
  /** Plain-language description of where things stand; shown in the menu, never as a tracker. */
  objective: string;
  /** Interaction ids available in this state. Everything else is refused by the engine. */
  interactions: string[];
  /** Entity ids Quinn may highlight or route to in this state. */
  destinations: string[];
  /** Graduated hints, gentlest first. */
  hints: HintDef[];
  /** Transition table: event name -> next state id. */
  on: Record<string, string>;
}

export interface QuestEntity {
  label: string;
  /** Short neutral description that may be given to the companion as context. */
  description: string;
}

/**
 * The small Quest contract. Content and configuration live here as data;
 * unique behaviour lives in the quest's own module.
 */
export interface QuestManifest {
  id: string;
  title: string;
  /** The role the player is cast in for this Quest. */
  role: string;
  /** What the player should be able to understand or say afterwards. */
  learningOutcome: string;
  zone: string;
  entryPoint: { x: number; z: number; facingDeg: number };
  entities: Record<string, QuestEntity>;
  initialState: string;
  states: Record<string, QuestStateDef>;
  /** The Quest is complete while the runtime is in one of these states. */
  completionStates: string[];
  returnDestination: string;
  /** Scripted companion lines, keyed by moment. The only dialogue Quinn has in this Quest. */
  lines: Record<string, string[]>;
}

/**
 * Authoritative quest state. Deterministic: the only way to change state is to dispatch
 * an event that the current state's transition table allows.
 */
export class QuestRuntime {
  private current: string;
  private hintLevel = new Map<string, number>();
  private completedOnce = false;

  constructor(
    readonly manifest: QuestManifest,
    private bus: EventBus<WorldEvents>,
  ) {
    validateManifest(manifest);
    this.current = manifest.initialState;
  }

  get state(): string {
    return this.current;
  }

  get def(): QuestStateDef {
    return this.manifest.states[this.current];
  }

  get isComplete(): boolean {
    return this.manifest.completionStates.includes(this.current);
  }

  /** True once the completion condition has been met at least once this visit. */
  get hasCompleted(): boolean {
    return this.completedOnce;
  }

  can(event: string): boolean {
    return Object.hasOwn(this.def.on, event);
  }

  allows(interactionId: string): boolean {
    return this.def.interactions.includes(interactionId);
  }

  dispatch(event: string): boolean {
    // Own properties only, so names inherited from Object can never act as events.
    if (!Object.hasOwn(this.def.on, event)) return false;
    const next = this.def.on[event];
    const from = this.current;
    this.current = next;
    this.bus.emit('quest:state', { from, to: next, via: event });
    if (this.isComplete && !this.completedOnce) {
      this.completedOnce = true;
      this.bus.emit('quest:complete', { questId: this.manifest.id });
    }
    return true;
  }

  /** How many hints have been delivered in the current state. */
  get hintsDelivered(): number {
    return this.hintLevel.get(this.current) ?? 0;
  }

  /**
   * Returns the hint at `level` (1-based) if given, otherwise the next undelivered one.
   * Never skips ahead of what the player has asked for; repeats the last hint once exhausted.
   */
  takeHint(level?: number): { level: number; hint: HintDef } | null {
    const hints = this.def.hints;
    if (hints.length === 0) return null;
    const delivered = this.hintsDelivered;
    const wanted = level ?? delivered + 1;
    const bounded = Math.max(1, Math.min(wanted, delivered + 1, hints.length));
    this.hintLevel.set(this.current, Math.max(delivered, bounded));
    return { level: bounded, hint: hints[bounded - 1] };
  }

  reset(): void {
    this.current = this.manifest.initialState;
    this.hintLevel.clear();
    this.completedOnce = false;
  }
}

/** Fails fast on a malformed manifest so content errors surface at load, not mid-play. */
export function validateManifest(m: QuestManifest): void {
  const fail = (msg: string): never => {
    throw new Error(`Quest manifest "${m.id}": ${msg}`);
  };
  if (!m.states[m.initialState]) fail(`initial state "${m.initialState}" is not defined`);
  for (const id of m.completionStates) if (!m.states[id]) fail(`completion state "${id}" is not defined`);
  for (const [id, def] of Object.entries(m.states)) {
    for (const [event, next] of Object.entries(def.on)) {
      if (!m.states[next]) fail(`state "${id}" on "${event}" leads to undefined state "${next}"`);
    }
    for (const dest of def.destinations) {
      if (!m.entities[dest]) fail(`state "${id}" lists unknown destination "${dest}"`);
    }
    for (const hint of def.hints) {
      if (hint.action && !def.destinations.includes(hint.action.target)) {
        fail(`state "${id}" has a hint targeting "${hint.action.target}", which is not a destination of that state`);
      }
    }
  }
}
