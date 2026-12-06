/**
 * The Run: Quinn takes a visitor through everything this place can do, at speed, against a
 * clock. A customer calls in ninety seconds; by the time they do, the visitor has seen their
 * business arrive, a payment go out of sight, the Lens, one connection, a customer pushing
 * back, what it is all called, and what there is to take away.
 *
 * It is a script of cues on a clock and nothing else. What each cue does to the world is the
 * caller's (src/main.ts); this file only says when. It can always be paused or left.
 */

/** How long it lasts. The clock on screen counts this down, so the two cannot disagree. */
export const RUN_SECONDS = 90;
/** How much faster than usual the world moves while it runs. */
export const RUN_PACE = 1.5;

export type RunAct =
  | 'city'
  | 'send'
  | 'look-out'
  | 'lens'
  | 'next-door'
  | 'connect'
  | 'seller'
  | 'atrium'
  | 'practice'
  | 'pick'
  | 'debrief'
  | 'offering'
  | 'stop-film'
  | 'stop-library'
  | 'stop-window'
  | 'stop-trail'
  | 'close';

export interface RunCue {
  /** Seconds from the start. */
  at: number;
  /** Something done to the world. */
  act?: RunAct;
  /** A line of Quinn's, by its key in the manifest. */
  say?: string;
  /** One or two words, large, for a moment. */
  word?: string;
  /** The height of the view, 0 (eye level) to 1 (from above). */
  lift?: number;
  /** The view turns at this rate, in radians a second, until told otherwise. */
  pan?: number;
}

/**
 * The script. `named` is whether a company name is set: the part that names real products
 * is left out where it is not, and the conversation is given the time instead.
 */
export function runScript(named: boolean): RunCue[] {
  const cues: RunCue[] = [
    { at: 0, say: 'run-start', word: 'Ninety seconds', lift: 0, pan: 0 },
    // Their business, all at once.
    // The opening line is 2.7 seconds when spoken, so the city starts to arrive under its
    // last word and the next line waits for it to finish.
    { at: 2.6, act: 'city', word: 'Their business' },
    { at: 3.2, say: 'run-city', lift: 1, pan: 0.03 },
    { at: 6.6, lift: 0.56 },
    { at: 7.6, act: 'send', say: 'run-payment', word: 'One payment', pan: -0.025 },
    { at: 12.2, say: 'run-lost' },
    { at: 14.6, act: 'look-out' },
    { at: 14.9, act: 'lens', say: 'run-lens', word: 'The Lens', lift: 0.74, pan: 0.02 },
    { at: 18.4, act: 'next-door', say: 'run-next-door', word: 'Next door' },
    { at: 21.2, act: 'connect', word: 'One connection', lift: 0.46, pan: 0 },
    { at: 23, act: 'send', say: 'run-connect' },
    { at: 26.6, act: 'seller', say: 'run-many', word: 'One of many', pan: 0.03 },
    // Saying it to someone.
    { at: 31, act: 'atrium', say: 'run-talk', word: 'Now say it', lift: 0, pan: 0 },
    { at: 36.4, act: 'practice', say: 'run-pushback', word: 'A customer' },
    { at: 38.6, act: 'pick' },
    { at: 40.8, act: 'pick' },
    { at: 43, act: 'pick' },
    { at: 45.2, act: 'pick' },
    { at: 47.4, act: 'pick', word: 'Five things' },
  ];
  if (named) {
    cues.push(
      { at: 51.5, act: 'debrief', say: 'run-names', word: 'What it is called' },
      { at: 53.6, act: 'offering' },
      { at: 55.4, act: 'offering' },
    );
  } else {
    cues.push({ at: 49.6, act: 'pick' }, { at: 51.8, act: 'pick' });
  }
  cues.push(
    // What there is to take away.
    { at: 57.4, act: 'stop-film', say: 'run-take', word: 'A film' },
    { at: 61, act: 'stop-library', word: 'Papers' },
    { at: 64.6, act: 'stop-window', word: 'A page' },
    { at: 68.2, act: 'stop-trail', word: 'Your trail' },
    { at: 72, act: 'close', say: 'run-all', word: 'All of it', lift: 0.22, pan: 0 },
    { at: 80, say: 'run-ten', word: 'Ten seconds', lift: 0, pan: 0 },
    { at: 85.6, say: 'run-go' },
    { at: 88.4, word: 'Go' },
  );
  return cues;
}

export interface RunHooks {
  act(act: RunAct): void;
  say(key: string): void;
  word(text: string): void;
  lift(height: number): void;
  pan(rate: number): void;
  /** The clock has run out. */
  done(): void;
}

/** The clock, as a visitor reads it: minutes and seconds left, never below nothing. */
export const clockText = (secondsLeft: number): string => {
  const s = Math.max(0, Math.ceil(secondsLeft));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export class Run {
  active = false;
  paused = false;
  private elapsed = 0;
  private next = 0;
  private cues: RunCue[] = [];

  constructor(private hooks: RunHooks) {}

  start(cues: RunCue[]): void {
    this.cues = [...cues].sort((a, b) => a.at - b.at);
    this.elapsed = 0;
    this.next = 0;
    this.paused = false;
    this.active = true;
    this.fire();
  }

  /** Leaves at once. Putting the world right afterwards is the caller's. */
  stop(): void {
    this.active = false;
    this.paused = false;
  }

  get remaining(): number {
    return Math.max(0, RUN_SECONDS - this.elapsed);
  }

  get clock(): string {
    return clockText(this.remaining);
  }

  /** `dt` is real time: the clock is honest even though the world is hurried. */
  update(dt: number): void {
    if (!this.active || this.paused) return;
    this.elapsed += dt;
    this.fire();
    if (this.active && this.elapsed >= RUN_SECONDS) {
      this.active = false;
      this.hooks.done();
    }
  }

  private fire(): void {
    while (this.active && this.next < this.cues.length && this.cues[this.next].at <= this.elapsed) {
      const cue = this.cues[this.next];
      this.next += 1;
      if (cue.lift !== undefined) this.hooks.lift(cue.lift);
      if (cue.pan !== undefined) this.hooks.pan(cue.pan);
      if (cue.act) this.hooks.act(cue.act);
      if (cue.word) this.hooks.word(cue.word);
      if (cue.say) this.hooks.say(cue.say);
    }
  }
}
