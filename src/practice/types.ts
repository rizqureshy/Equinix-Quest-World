import type { StoryElement } from '../quests/001-invisible-city/scenario';

/**
 * What a seller can do in one turn of a practice conversation. A scenario's replies each name
 * one of these, and something the seller types is matched to one of them by plain words.
 */
export const MOVES = [
  'ask-need',
  'ask-impact',
  'ask-dependency',
  'ask-stakeholders',
  'explore-connection',
  'compare-honestly',
  'cost-value',
  'offer-verify',
  'acknowledge',
  'fact',
  'pitch',
  'promise',
  'dismiss',
] as const;
export type Move = (typeof MOVES)[number];

export interface Reply {
  move: Move;
  /** The line offered to someone who would rather pick than write. */
  say: string;
  /** The beat this leads to. */
  to: string;
  /** Which of the five elements of a customer value story this turn touches. */
  covers?: StoryElement[];
  /** What this turn did, in one sentence. An observation, never a mark. */
  note?: string;
  /** Extra words, particular to this scenario, that mean this reply when typed. */
  cues?: string[];
}

export interface Beat {
  /** What the customer says. */
  customer: string;
  /** If this line is an objection, its name as the feedback will list it. */
  objection?: string;
  /** What the seller may do next. A beat with none is an ending. */
  replies?: Reply[];
  /** At an ending: whether the customer wants to go on. */
  ending?: 'continues' | 'stalls';
}

export interface Scenario {
  id: string;
  /** Where it comes in the list of customers; lower is earlier. Files without one come last. */
  order?: number;
  title: string;
  /** One or two words for the button that chooses it. */
  tab: string;
  /** Where it sits in difficulty, in words. */
  level: string;
  customer: { name: string; role: string; company: string };
  /** What the seller knows going in. */
  situation: string;
  /** What the customer says when a typed line cannot be understood. */
  unclear: string;
  start: string;
  beats: Record<string, Beat>;
}

export interface Line {
  who: 'customer' | 'you';
  text: string;
  /** Set on a customer line that is an objection. */
  objection?: string;
}

export interface Summary {
  scenario: string;
  ending: 'continues' | 'stalls';
  covered: StoryElement[];
  missing: StoryElement[];
  /** Each objection met, and what the answer to it did. */
  objections: { objection: string; note: string | null }[];
  notes: string[];
  turns: number;
}
