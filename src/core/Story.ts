import type { EventBus, WorldEvents } from './EventBus';
import { chaptersOf, type QuestManifest, type QuestRuntime } from './QuestRuntime';

const NUMBER_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

export interface ChapterView {
  index: number;
  total: number;
  title: string;
  line: string;
}

/**
 * Gives a quest its shape as a story. Each chapter is announced once, when the state that
 * opens it is first reached, and the quest's own module can ask for the beats in between:
 * what the player's character has just realized, or how it ends.
 *
 * It only announces. Nothing here changes what the player can do or where they are looking.
 */
export class Story {
  private opened = new Set<string>();
  private home: QuestManifest | null = null;

  constructor(
    private quest: QuestRuntime,
    private bus: EventBus<WorldEvents>,
  ) {
    bus.on('quest:state', (e) => {
      const m = this.quest.manifest;
      // Starting a quest over starts its story over.
      const again = e.via === 'quest-reset' || (e.via === 'quest-entered' && m !== this.home);
      if (again) this.forget(m);
      if (e.via === 'quest-restored') {
        this.recap();
        return;
      }
      this.open(e.via === 'quest-entered' ? 2.4 : 0.9, again);
    });
  }

  private forget(m: QuestManifest): void {
    for (const key of [...this.opened]) if (key.startsWith(`${m.id}:`)) this.opened.delete(key);
  }

  /** Call when the experience begins: the home quest's first chapter opens. */
  begin(delay = 1.2, announce = true): void {
    this.home = this.quest.manifest;
    if (announce) this.open(delay);
    // Coming straight back to another quest: the home quest's opening counts as told.
    else this.opened.add(`${this.home.id}:${this.quest.state}`);
  }

  /** Leaving altogether: every story can be told again. */
  reset(): void {
    this.opened.clear();
  }

  /** The chapter the story has reached: the latest one opened in the quest in force. */
  get chapter(): ChapterView | null {
    const m = this.quest.manifest;
    const chapters = chaptersOf(m);
    let found: ChapterView | null = null;
    chapters.forEach((c, i) => {
      if (this.opened.has(`${m.id}:${c.state}`)) found = { index: i + 1, total: chapters.length, title: c.title, line: c.line };
    });
    return found;
  }

  /**
   * The player has come back to a quest part-way through: every chapter up to where they
   * were counts as told, and the one they are in is announced again so they know where they are.
   */
  private recap(): void {
    const m = this.quest.manifest;
    const chapters = chaptersOf(m);
    const order = Object.keys(m.states);
    const at = order.indexOf(this.quest.state);
    let last = -1;
    chapters.forEach((c, i) => {
      if (order.indexOf(c.state) <= at) {
        this.opened.add(`${m.id}:${c.state}`);
        last = i;
      }
    });
    if (last < 0) return;
    const label = `${m.title} · Chapter ${NUMBER_WORDS[last] ?? last + 1}`;
    this.bus.emit('story:beat', { kind: 'chapter', label, title: chapters[last].title, line: chapters[last].line, delay: 1.2, fresh: true });
  }

  private open(delay: number, fresh = false): void {
    const m = this.quest.manifest;
    const chapters = chaptersOf(m);
    const i = chapters.findIndex((c) => c.state === this.quest.state);
    if (i < 0) return;
    const key = `${m.id}:${chapters[i].state}`;
    if (this.opened.has(key)) return;
    this.opened.add(key);
    const label = `${m.title} · Chapter ${NUMBER_WORDS[i] ?? i + 1}`;
    this.bus.emit('story:beat', { kind: 'chapter', label, title: chapters[i].title, line: chapters[i].line, delay, fresh, quiet: i > 0 });
  }

  /** Announces one of the quest's named beats. Returns false when the quest has no such beat. */
  beat(key: string, delay = 0): boolean {
    const all = this.quest.manifest.beats;
    // Own properties only, so a name inherited from Object can never pass as a beat.
    if (!all || !Object.hasOwn(all, key)) return false;
    const def = all[key];
    this.bus.emit('story:beat', { kind: def.kind, label: def.label, title: def.title, line: def.line ?? null, delay });
    return true;
  }
}
