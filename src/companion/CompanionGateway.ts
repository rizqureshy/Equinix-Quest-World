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
}

/**
 * The controlled door between any companion "brain" and the world.
 *
 * The scripted Quinn in this build and a future live voice agent call the same methods.
 * The engine validates every identifier against the quest manifest and current state,
 * performs the effect, and returns a result. A companion can read context and ask for
 * bounded presentation effects; it can never change quest progress.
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
    };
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
