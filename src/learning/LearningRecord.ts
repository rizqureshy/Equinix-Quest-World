import { STORY_ELEMENTS, type StoryElement } from '../quests/001-invisible-city/scenario';

/** The parts of the course a learner can take. */
export const ACTIVITIES = ['invisible-city', 'practice', 'debrief', 'tour'] as const;
export type Activity = (typeof ACTIVITIES)[number];

export const ACTIVITY_WORDS: Record<Activity, string> = {
  'invisible-city': 'The Invisible City, finished',
  practice: 'A practice conversation, played to an ending',
  debrief: 'The debrief, read',
  tour: 'The tour, all six stops',
};

/**
 * What counts as having completed the course. It is a decision for whoever owns the training,
 * so it is one line here: finish the simulation and play one practice conversation to an end.
 * Whether the conversation went well is not part of it; that is practice, not a test.
 */
export const REQUIRED: readonly Activity[] = ['invisible-city', 'practice'];

export interface LearningState {
  /** Which activities have been done. */
  done: Activity[];
  /** Which of the five elements a practice conversation has touched, across all of them. */
  elements: Record<StoryElement, boolean>;
  /** How many practice conversations reached an ending. */
  conversations: number;
  complete: boolean;
  /** Seconds since the record began. */
  seconds: number;
}

/**
 * What a learner did, as facts: which parts were finished and which of the five elements their
 * practice touched. It holds no words anyone typed or said, no marks and no rankings. It lives
 * in memory; it leaves the page only if a learning system launched the page and is told (see
 * Scorm.ts), or if the learner downloads their own trail.
 */
export class LearningRecord {
  private done = new Set<Activity>();
  private elements = new Set<StoryElement>();
  private conversations = 0;
  private began: number;
  private listeners: ((state: LearningState) => void)[] = [];

  constructor(private now: () => number = () => Date.now()) {
    this.began = now();
  }

  onChange(listener: (state: LearningState) => void): void {
    this.listeners.push(listener);
  }

  private changed(): void {
    const state = this.state;
    for (const l of this.listeners) l(state);
  }

  /** An activity was finished. Saying so twice changes nothing. */
  finish(activity: Activity): void {
    if (this.done.has(activity)) return;
    this.done.add(activity);
    this.changed();
  }

  /** A practice conversation reached an ending, having touched these elements. */
  practised(covered: readonly StoryElement[]): void {
    this.conversations += 1;
    for (const e of covered) this.elements.add(e);
    this.done.add('practice');
    this.changed();
  }

  get complete(): boolean {
    return REQUIRED.every((a) => this.done.has(a));
  }

  get state(): LearningState {
    return {
      done: ACTIVITIES.filter((a) => this.done.has(a)),
      elements: Object.fromEntries(STORY_ELEMENTS.map((e) => [e, this.elements.has(e)])) as Record<StoryElement, boolean>,
      conversations: this.conversations,
      complete: this.complete,
      seconds: Math.max(0, Math.round((this.now() - this.began) / 1000)),
    };
  }

  reset(): void {
    this.done.clear();
    this.elements.clear();
    this.conversations = 0;
    this.began = this.now();
    this.changed();
  }
}
