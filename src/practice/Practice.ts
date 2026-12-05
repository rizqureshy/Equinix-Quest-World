import { STORY_ELEMENTS, type StoryElement } from '../quests/001-invisible-city/scenario';
import { MOVES, type Beat, type Line, type Reply, type Scenario, type Summary } from './types';
import { understand } from './understand';

/** Everything wrong with a scenario, in words an author can act on. Empty means it is sound. */
export function scenarioProblems(s: Scenario): string[] {
  const problems: string[] = [];
  const say = (text: string): void => void problems.push(`${s.id || '(no id)'}: ${text}`);
  if (!s.id || !/^[a-z0-9-]+$/.test(s.id)) say('needs an id of lower-case letters, digits and hyphens');
  for (const key of ['title', 'tab', 'level', 'situation', 'unclear', 'start'] as const) if (!s[key]) say(`needs "${key}"`);
  if (!s.customer?.name || !s.customer?.role || !s.customer?.company) say('needs a customer with a name, a role and a company');
  if (!s.beats || !s.beats[s.start]) say(`starts at "${s.start}", which is not one of its beats`);
  const beats = Object.entries(s.beats ?? {});
  const reached = new Set<string>();
  const walk = (id: string): void => {
    if (reached.has(id) || !s.beats[id]) return;
    reached.add(id);
    for (const r of s.beats[id].replies ?? []) walk(r.to);
  };
  if (s.beats?.[s.start]) walk(s.start);
  for (const [id, beat] of beats) {
    if (!beat.customer) say(`beat "${id}" has nothing for the customer to say`);
    if (!reached.has(id)) say(`beat "${id}" can never be reached`);
    const replies = beat.replies ?? [];
    if (replies.length === 0 && !beat.ending) say(`beat "${id}" has no replies, so it is an ending and must say whether the customer "continues" or "stalls"`);
    if (replies.length > 0 && beat.ending) say(`beat "${id}" is marked as an ending but has replies`);
    if (replies.length === 1) say(`beat "${id}" offers only one reply; a turn with no choice is not practice`);
    for (const r of replies) {
      if (!(MOVES as readonly string[]).includes(r.move)) say(`beat "${id}" has a reply with an unknown move "${r.move}"`);
      if (!r.say) say(`beat "${id}" has a reply with nothing to say`);
      if (!s.beats[r.to]) say(`beat "${id}" leads to "${r.to}", which does not exist`);
      for (const c of r.covers ?? []) if (!(STORY_ELEMENTS as readonly string[]).includes(c)) say(`beat "${id}" covers "${c}", which is not one of the five elements`);
    }
    if (new Set(replies.map((r) => r.move)).size !== replies.length) say(`beat "${id}" offers the same move twice; a typed line could not tell them apart`);
  }
  if (!beats.some(([, b]) => b.ending === 'continues')) say('has no ending in which the customer wants to continue');
  // No figures: a practice customer must not teach a seller to quote numbers nobody measured.
  const text = [s.situation, ...beats.flatMap(([, b]) => [b.customer, ...(b.replies ?? []).flatMap((r) => [r.say, r.note ?? ''])])].join(' ');
  if (/\d+\s*(ms|milliseconds|%|percent|x faster|times faster)/i.test(text) || /[$€£]\s*\d/.test(text)) say('quotes a figure; scenarios carry no speeds, savings or prices');
  return problems;
}

/** The most of the five elements any one path through a scenario can touch. */
export function reachableElements(s: Scenario): StoryElement[] {
  const found = new Set<StoryElement>();
  const seen = new Set<string>();
  const walk = (id: string): void => {
    if (seen.has(id)) return;
    seen.add(id);
    for (const r of s.beats[id]?.replies ?? []) {
      for (const c of r.covers ?? []) found.add(c);
      walk(r.to);
    }
  };
  walk(s.start);
  return STORY_ELEMENTS.filter((e) => found.has(e));
}

/**
 * One practice conversation. The customer is scripted: each beat says what they say and what
 * the seller may do, and a typed line is matched to one of those by plain words. Nothing the
 * seller types leaves this object, and it is gone when the conversation is closed.
 *
 * A live customer (a language model behind a server) would implement the same four things:
 * `lines`, `options`, `say` and `summary`. See docs/EXTENDING.md.
 */
export class Practice {
  readonly lines: Line[] = [];
  private beatId: string;
  private covered = new Set<StoryElement>();
  private notes: string[] = [];
  private met: { objection: string; note: string | null }[] = [];
  private turns = 0;
  /** How many typed lines in a row the customer could not follow. */
  missed = 0;

  constructor(readonly scenario: Scenario) {
    this.beatId = scenario.start;
    this.hear(this.beat);
  }

  private get beat(): Beat {
    return this.scenario.beats[this.beatId];
  }

  private hear(beat: Beat): void {
    this.lines.push({ who: 'customer', text: beat.customer, ...(beat.objection ? { objection: beat.objection } : {}) });
    if (beat.objection) this.met.push({ objection: beat.objection, note: null });
  }

  get ended(): boolean {
    return !this.beat.replies?.length;
  }

  /** The lines on offer for this turn, for someone who would rather pick than write. */
  get options(): readonly Reply[] {
    return this.beat.replies ?? [];
  }

  private take(reply: Reply, words: string): void {
    const answering = this.beat.objection;
    this.lines.push({ who: 'you', text: words });
    this.turns += 1;
    this.missed = 0;
    for (const c of reply.covers ?? []) this.covered.add(c);
    if (reply.note) this.notes.push(reply.note);
    if (answering) {
      // The answer to an objection is remembered beside it.
      const entry = [...this.met].reverse().find((m) => m.objection === answering && m.note === null);
      if (entry) entry.note = reply.note ?? null;
    }
    this.beatId = reply.to;
    this.hear(this.beat);
  }

  /** Picks one of the lines on offer. */
  choose(index: number): boolean {
    const reply = this.options[index];
    if (!reply || this.ended) return false;
    this.take(reply, reply.say);
    return true;
  }

  /**
   * Says a line in the seller's own words. Returns false if the customer could not follow it,
   * in which case they say so and the turn is still the seller's.
   */
  say(text: string): boolean {
    const words = text.trim().replace(/\s+/g, ' ').slice(0, 400);
    if (!words || this.ended) return false;
    const reply = understand(words, this.options);
    if (!reply) {
      this.lines.push({ who: 'you', text: words }, { who: 'customer', text: this.scenario.unclear });
      this.missed += 1;
      return false;
    }
    this.take(reply, words);
    return true;
  }

  /** What the conversation did. Only meaningful once it has ended. */
  summary(): Summary {
    return {
      scenario: this.scenario.id,
      ending: this.beat.ending ?? 'stalls',
      covered: STORY_ELEMENTS.filter((e) => this.covered.has(e)),
      missing: STORY_ELEMENTS.filter((e) => !this.covered.has(e)),
      objections: this.met.map((m) => ({ ...m })),
      notes: [...this.notes],
      turns: this.turns,
    };
  }
}
