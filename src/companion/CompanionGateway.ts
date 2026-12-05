import type { QuestRuntime } from '../core/QuestRuntime';

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; reason: string };

/** The only context a companion ever receives. Synthetic, minimal, and built by the engine. */
export interface PlayerContext {
  zone: string;
  role: string;
  questId: string;
  questTitle: string;
  state: string;
  objective: string;
  focusedObject: string | null;
  availableDestinations: { id: string; label: string; description: string }[];
  hintsDelivered: number;
  /** What is loaded into the Canvas right now, if anything. */
  loadedProgram: string | null;
  /** Everything Quinn is able to load. */
  availablePrograms: { id: string; title: string; description: string }[];
}

export interface QuestStatus {
  questId: string;
  state: string;
  complete: boolean;
  completedThisVisit: boolean;
}

/** World-side effects the gateway may trigger. Implemented by the scene; mocked in tests. */
export interface CompanionEffects {
  highlight(entityId: string): void;
  showPath(entityId: string): void;
  lead(entityId: string): void;
  replay(momentId: string): boolean;
  setDismissed(dismissed: boolean): void;
  focusedEntity(): string | null;
  /** Everything that can be loaded into the Canvas. */
  programs(): { id: string; title: string; description: string }[];
  /** The program that is present, arriving or leaving, if any. */
  loadedProgram(): string | null;
  /** True while something is arriving or leaving. */
  programBusy(): boolean;
  loadProgram(programId: string): void;
  unloadProgram(): void;
  /** Puts the loaded program back to how it arrived. False if it has nothing to reset. */
  resetProgram(): boolean;
  /**
   * Called before a change that would throw away what the player has done in a quest. If
   * something is at stake the scene asks the player and returns true: `proceed` then runs
   * only if they agree. Returns false when nothing would be lost.
   */
  confirmLoss?(change: 'unload' | 'replace' | 'reset', proceed: () => void): boolean;
  /**
   * The tools of whichever quest is in force. Each returns false when the quest refuses,
   * for whatever reason; the quest's own deterministic rules decide, never the caller.
   */
  quest: QuestTools;
}

/** What a quest lets a companion do on the player's behalf. None of it changes progress by itself. */
export interface QuestTools {
  /** Shows the player what is known about an entity. */
  inspect(entityId: string): boolean;
  /** Switches the quest's way of seeing on or off, where it has one. */
  setLens(enabled: boolean): boolean;
  /** Replays a demonstration the quest offers, such as a route. */
  replayRoute(mode: 'current' | 'existing'): boolean;
  /** Puts a choice in front of the player. It never makes the choice. */
  previewConnection(entityId: string): boolean;
  /** True while the quest is waiting for the player's own words. */
  awaitingReflection(): boolean;
  /** Hands the player's words to the quest. They go nowhere else. */
  reflect(text: string): boolean;
  /** Moves to the quest's next perspective, when it is offering one. */
  stepBack(): boolean;
}

/**
 * The controlled door between any companion "brain" and the world.
 *
 * The scripted Quinn in this build and a future live voice agent call the same methods.
 * The engine validates every identifier against the quest manifest, the list of loadable
 * programs and the current state, performs the effect, and returns a result.
 *
 * Quinn is the operator of this reality, so the gateway includes controlled transformations:
 * loading a program, taking it away, putting it back to its start. Those are the only
 * changes to the world a companion can make. It can never change quest progress.
 *
 * Method names follow the Design Bible's proposed interface. They are application
 * interfaces, not provider API names.
 */
export class CompanionGateway {
  private dismissed = false;

  constructor(
    private quest: QuestRuntime,
    private effects: CompanionEffects,
    private replayable: readonly string[] = [],
  ) {}

  getPlayerContext(): PlayerContext {
    const m = this.quest.manifest;
    return {
      zone: m.zone,
      role: m.role,
      questId: m.id,
      questTitle: m.title,
      state: this.quest.state,
      objective: this.quest.def.objective,
      focusedObject: this.effects.focusedEntity(),
      availableDestinations: this.quest.def.destinations.map((id) => ({
        id,
        label: m.entities[id].label,
        description: m.entities[id].description,
      })),
      hintsDelivered: this.quest.hintsDelivered,
      loadedProgram: this.effects.loadedProgram(),
      availablePrograms: this.effects.programs(),
    };
  }

  /** What Quinn is able to load, and whether each is present now. */
  listPrograms(): { id: string; title: string; description: string; loaded: boolean }[] {
    const loaded = this.effects.loadedProgram();
    return this.effects.programs().map((p) => ({ ...p, loaded: p.id === loaded }));
  }

  /**
   * Loads a program into the Canvas. Only programs on the engine's own list can be named;
   * one thing changes at a time; if another program is present it is taken away first.
   */
  /** What is in the Canvas right now, if anything. */
  get loadedProgram(): string | null {
    return this.effects.loadedProgram();
  }

  loadProgram(programId: string, done?: () => void): ActionResult {
    const refusal = (): ActionResult | null => {
      if (typeof programId !== 'string' || !this.effects.programs().some((p) => p.id === programId)) {
        return { ok: false, reason: 'unknown_program' };
      }
      if (this.effects.programBusy()) return { ok: false, reason: 'busy' };
      if (this.effects.loadedProgram() === programId) return { ok: false, reason: 'already_loaded' };
      return null;
    };
    const no = refusal();
    if (no) return no;
    const replacing = this.effects.loadedProgram() !== null;
    return this.guarded(replacing ? 'replace' : null, () => {
      if (refusal()) return false;
      this.effects.loadProgram(programId);
      return true;
    }, done);
  }

  /** Takes away whatever is loaded, returning the world to white. */
  unloadProgram(done?: () => void): ActionResult {
    const refusal = (): ActionResult | null => {
      if (this.effects.programBusy()) return { ok: false, reason: 'busy' };
      if (this.effects.loadedProgram() === null) return { ok: false, reason: 'nothing_loaded' };
      return null;
    };
    const no = refusal();
    if (no) return no;
    return this.guarded('unload', () => {
      if (refusal()) return false;
      this.effects.unloadProgram();
      return true;
    }, done);
  }

  /** Puts the loaded program back to how it arrived, without unloading it. */
  resetProgram(done?: () => void): ActionResult {
    if (this.effects.programBusy()) return { ok: false, reason: 'busy' };
    if (this.effects.loadedProgram() === null) return { ok: false, reason: 'nothing_loaded' };
    const result = this.guarded('reset', () => !this.effects.programBusy() && this.effects.resetProgram(), done);
    return !result.ok && result.reason === 'refused' ? { ok: false, reason: 'nothing_to_reset' } : result;
  }

  /**
   * Makes a change at once when nothing of the player's would be lost by it, and otherwise
   * only after they have agreed. `done` runs when the change has actually been made.
   */
  private guarded(change: 'unload' | 'replace' | 'reset' | null, make: () => boolean, done?: () => void): ActionResult {
    const go = (): boolean => {
      if (!make()) return false;
      done?.();
      return true;
    };
    if (change && this.effects.confirmLoss?.(change, () => void go())) return { ok: false, reason: 'awaiting_confirmation' };
    return go() ? { ok: true, data: undefined } : { ok: false, reason: 'refused' };
  }

  // --- Quest tools -----------------------------------------------------------------
  // A companion may look, show and suggest. Anything consequential inside a quest (making
  // or removing a connection, for instance) is confirmed by the player in the world, and
  // there is deliberately no method here that does it for them.

  inspectEntity(entityId: string): ActionResult {
    const refusal = this.checkDestination(entityId);
    if (refusal) return refusal;
    return this.effects.quest.inspect(entityId) ? { ok: true, data: undefined } : { ok: false, reason: 'not_available_in_current_state' };
  }

  toggleLens(enabled: boolean): ActionResult {
    if (typeof enabled !== 'boolean') return { ok: false, reason: 'invalid_argument' };
    return this.effects.quest.setLens(enabled) ? { ok: true, data: undefined } : { ok: false, reason: 'not_available_in_current_state' };
  }

  replayRoute(mode: 'current' | 'existing' = 'current'): ActionResult {
    if (mode !== 'current' && mode !== 'existing') return { ok: false, reason: 'invalid_argument' };
    return this.effects.quest.replayRoute(mode) ? { ok: true, data: undefined } : { ok: false, reason: 'not_available_in_current_state' };
  }

  /** Opens a possible connection for the player to consider. The player confirms it, or does not. */
  previewConnection(entityId: string): ActionResult {
    const refusal = this.checkDestination(entityId);
    if (refusal) return refusal;
    return this.effects.quest.previewConnection(entityId) ? { ok: true, data: undefined } : { ok: false, reason: 'not_available_in_current_state' };
  }

  get awaitingReflection(): boolean {
    return this.effects.quest.awaitingReflection();
  }

  /** Passes the player's own words to the quest that asked for them. Bounded, and never stored here. */
  submitReflection(text: string): ActionResult {
    if (typeof text !== 'string' || text.trim().length === 0) return { ok: false, reason: 'invalid_argument' };
    if (!this.effects.quest.awaitingReflection()) return { ok: false, reason: 'not_available_in_current_state' };
    return this.effects.quest.reflect(text.slice(0, 600)) ? { ok: true, data: undefined } : { ok: false, reason: 'not_available_in_current_state' };
  }

  stepBack(): ActionResult {
    return this.effects.quest.stepBack() ? { ok: true, data: undefined } : { ok: false, reason: 'not_available_in_current_state' };
  }

  getQuestStatus(): QuestStatus {
    return {
      questId: this.quest.manifest.id,
      state: this.quest.state,
      complete: this.quest.isComplete,
      completedThisVisit: this.quest.hasCompleted,
    };
  }

  highlightObject(objectId: string): ActionResult {
    const refusal = this.checkDestination(objectId);
    if (refusal) return refusal;
    this.effects.highlight(objectId);
    return { ok: true, data: undefined };
  }

  showPath(destinationId: string): ActionResult {
    const refusal = this.checkDestination(destinationId);
    if (refusal) return refusal;
    this.effects.showPath(destinationId);
    return { ok: true, data: undefined };
  }

  /** Not in the Bible's list: lets Quinn drift toward something instead of pointing at it. */
  leadToward(destinationId: string): ActionResult {
    const refusal = this.checkDestination(destinationId);
    if (refusal) return refusal;
    this.effects.lead(destinationId);
    return { ok: true, data: undefined };
  }

  /**
   * Delivers one bounded clue. Hints come only from the manifest's ladder for the current
   * state, and the ladder cannot be skipped: asking for level 3 first still yields level 1.
   */
  offerHint(level?: number): ActionResult<{ level: number; text: string }> {
    if (level !== undefined && (!Number.isInteger(level) || level < 1)) {
      return { ok: false, reason: 'invalid_level' };
    }
    const taken = this.quest.takeHint(level);
    if (!taken) return { ok: false, reason: 'no_hints_in_this_state' };
    const action = taken.hint.action;
    if (action) {
      if (action.type === 'highlight') this.effects.highlight(action.target);
      else if (action.type === 'path') this.effects.showPath(action.target);
      else this.effects.lead(action.target);
    }
    return { ok: true, data: { level: taken.level, text: taken.hint.text } };
  }

  replayMoment(momentId: string): ActionResult {
    if (!this.replayable.includes(momentId)) return { ok: false, reason: 'unknown_moment' };
    if (!this.effects.replay(momentId)) return { ok: false, reason: 'moment_not_available_yet' };
    return { ok: true, data: undefined };
  }

  dismissCompanion(): ActionResult {
    this.dismissed = true;
    this.effects.setDismissed(true);
    return { ok: true, data: undefined };
  }

  recallCompanion(): ActionResult {
    this.dismissed = false;
    this.effects.setDismissed(false);
    return { ok: true, data: undefined };
  }

  get isDismissed(): boolean {
    return this.dismissed;
  }

  private checkDestination(id: unknown): { ok: false; reason: string } | null {
    // Own properties only: names such as "constructor" must never pass as identifiers.
    if (typeof id !== 'string' || !Object.hasOwn(this.quest.manifest.entities, id)) {
      return { ok: false, reason: 'unknown_object' };
    }
    if (!this.quest.def.destinations.includes(id)) {
      return { ok: false, reason: 'not_available_in_current_state' };
    }
    return null;
  }
}
