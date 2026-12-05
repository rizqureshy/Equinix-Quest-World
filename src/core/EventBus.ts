/** Minimal typed publish/subscribe. The only channel between engine, quest, companion, audio and UI. */
export class EventBus<E extends Record<string, unknown>> {
  private handlers = new Map<keyof E, Set<(payload: never) => void>>();

  on<K extends keyof E>(type: K, handler: (payload: E[K]) => void): () => void {
    let set = this.handlers.get(type);
    if (!set) {
      set = new Set();
      this.handlers.set(type, set);
    }
    set.add(handler as (payload: never) => void);
    return () => set.delete(handler as (payload: never) => void);
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    const set = this.handlers.get(type);
    if (!set) return;
    for (const handler of [...set]) (handler as (payload: E[K]) => void)(payload);
  }
}

/** Events shared across the shell. Quests may emit these; they never reach into other systems directly. */
export type WorldEvents = {
  /** The authoritative quest state changed. */
  'quest:state': { from: string; to: string; via: string };
  /** The quest's completion condition was met. */
  'quest:complete': { questId: string };
  /** Something within the quest's current state changed: what can be done may be different now. */
  'quest:changed': Record<string, never>;
  /** The player asked for Quinn. */
  /** Quinn is asked what to do next. `unprompted` when the world asks, not the player: a Quinn told to stay quiet then stays quiet. */
  'companion:call': { unprompted?: boolean };
  /**
   * The quest asks the companion to deliver scripted lines, optionally from a fixed spot.
   * `station: null` releases the companion back to the player's side.
   */
  'companion:cue': {
    key: string;
    station?: { x: number; y: number; z: number } | null;
    /** Cut off whatever Quinn is saying. */
    interrupt?: boolean;
    /** Seconds to wait before speaking. */
    delay?: number;
    /** The player asked for this, so it is said even when Quinn has been told to stay quiet. */
    prompted?: boolean;
  };
  /** A line of dialogue started (text) or the speaker fell silent (null). */
  'caption': { speaker: string; text: string } | null;
  /** The interaction focus changed. */
  'focus': { id: string; label: string } | null;
  /** A named, one-shot moment in the world, for audio and other observers. `at` places its sound. */
  'moment': { id: string; at?: { x: number; y: number; z: number } };
  /** Something is being loaded into, or unloaded from, the Canvas. */
  'program': { id: string; phase: 'loading' | 'ready' | 'unloading' | 'gone' };
  /**
   * A beat of the story, shown for a few seconds as a title card: a chapter opening, something
   * the player's character realizes, or an ending. It never takes control and can be ignored.
   */
  'story:beat': {
    kind: 'chapter' | 'thought' | 'ending';
    label: string;
    title: string;
    line: string | null;
    /** Seconds to wait before it appears. */
    delay?: number;
    /** A story is starting over: anything still waiting to be shown belongs to the last telling. */
    fresh?: boolean;
    /**
     * A chapter turning in the middle of a story. It is said in the quest's line of status and
     * not as a card, because the player is usually watching what made it turn.
     */
    quiet?: boolean;
  };
  /** The player asked Quinn for something, in words. */
  'request': { text: string; via: 'typed' | 'spoken' | 'chosen' };
};
