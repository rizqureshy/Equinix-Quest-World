import type { StorageLike } from './Settings';

/** A quest left part-way through, as kept in this browser. */
export interface SavedVisit {
  quest: string;
  /** Where the story had got to, for the words on the Continue button. */
  chapter: { index: number; total: number } | null;
  /** The quest's own checkpoint. The quest checks every part of it before using it. */
  data: unknown;
}

const KEY = 'questworld.visit.v1';
/** A visit older than this is not offered again: the player has moved on. */
export const VISIT_MAX_AGE_MS = 12 * 60 * 60 * 1000;

interface Removable extends StorageLike {
  removeItem?(key: string): void;
}

/**
 * Remembers one unfinished quest so that a reload of the page does not lose the player's
 * place. It stays in this browser, holds no words the player typed or said and nothing that
 * identifies them, is replaced as they go, and is forgotten when the quest is finished,
 * cleared away or half a day old.
 */
export class VisitStore {
  private last = '';

  constructor(
    private storage: Removable | null,
    private now: () => number = () => Date.now(),
  ) {}

  save(visit: SavedVisit): void {
    const body = JSON.stringify(visit);
    if (body === this.last) return;
    this.last = body;
    try {
      this.storage?.setItem(KEY, JSON.stringify({ at: this.now(), visit }));
    } catch {
      // Storage full or refused: the game carries on without a place to come back to.
    }
  }

  clear(): void {
    if (this.last === '-') return;
    this.last = '-';
    try {
      if (this.storage?.removeItem) this.storage.removeItem(KEY);
      else this.storage?.setItem(KEY, '');
    } catch {
      // Nothing to do.
    }
  }

  /** The visit to offer, or null if there is none, it is too old, or it cannot be read. */
  load(): SavedVisit | null {
    try {
      const raw = this.storage?.getItem(KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null) return null;
      const { at, visit } = parsed as { at?: unknown; visit?: unknown };
      if (typeof at !== 'number' || this.now() - at > VISIT_MAX_AGE_MS || this.now() < at) return null;
      if (typeof visit !== 'object' || visit === null) return null;
      const v = visit as Partial<SavedVisit>;
      if (typeof v.quest !== 'string' || typeof v.data !== 'object' || v.data === null) return null;
      const c = v.chapter;
      const chapter =
        c && typeof c.index === 'number' && typeof c.total === 'number' && c.index >= 1 && c.index <= c.total && c.total <= 99
          ? { index: Math.floor(c.index), total: Math.floor(c.total) }
          : null;
      return { quest: v.quest, chapter, data: v.data };
    } catch {
      return null;
    }
  }
}
