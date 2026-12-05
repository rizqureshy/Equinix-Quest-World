/**
 * The practice conversation in the Atrium. It is scripted: a handful of turns with Meridian's
 * CTO, an invented person at an invented company. Each ending says what the opening did, in
 * one line. Nothing is scored and nothing the visitor chooses is kept.
 */
export interface Turn {
  /** What the customer says. */
  customer: string;
  /** What the visitor may say next. An ending has none. */
  choices?: { say: string; to: string }[];
  /** At an ending: what that opening did. An observation, not a mark. */
  note?: string;
}

export const CUSTOMER = "Meridian's CTO";

export const CONVERSATION: Record<string, Turn> = {
  start: {
    customer: 'Payments work. They are just less predictable than I would like. So, why are you here?',
    choices: [
      { say: 'We have a product that fixes that.', to: 'product' },
      { say: 'What do you need payments to do that they do not do today?', to: 'need' },
      { say: 'Did you know your payment processor is in the same facility as you?', to: 'fact' },
    ],
  },
  product: {
    customer: 'Everyone who sits in that chair says so. You have not asked what I am trying to do.',
    note: 'This opening led with a product. The customer had not said what they need yet.',
  },
  fact: {
    customer: 'I did not. Is that useful? I am not sure what you would do with it.',
    note: 'A true and interesting fact, offered before the need it answers. It had nowhere to land.',
  },
  need: {
    customer: 'To settle the same way every time. The board asks me why they do not, and I cannot say.',
    choices: [
      { say: 'Which partner does that depend on most?', to: 'dependency' },
      { say: 'We can guarantee it settles faster.', to: 'promise' },
    ],
  },
  promise: {
    customer: 'Can you? What would you have to check before you could promise me that?',
    note: 'The need was found, and then a promise came before anything had been verified.',
  },
  dependency: {
    customer: 'Our payment processor. Strange thing: I am told they are in the same building as us.',
    choices: [{ say: 'Then there may be a shorter way between you. Shall we find out what it would take?', to: 'explore' }],
  },
  explore: {
    customer: 'Yes. Show me what you would need to check.',
    note: 'A need, who it depends on, a connection to explore, and an offer to verify before promising.',
  },
};
