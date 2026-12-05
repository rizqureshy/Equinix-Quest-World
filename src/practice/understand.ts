import type { Move, Reply } from './types';

/**
 * How a typed line is understood: plain words, matched in the page. Nothing is sent anywhere
 * and nothing is learned from what is typed. It is deliberately simple, and it is wrong
 * sometimes; the customer then says they did not follow, and the lines to pick from open.
 */
export const MOVE_CUES: Record<Move, string[]> = {
  'ask-need': ['what do you need', 'what are you trying', 'trying to do', 'trying to achieve', 'what matters', 'what would you like', 'what is on your list', "what's on your list", 'your goal', 'your priorit', 'what made', 'what prompted', 'why now', 'what does good look like', 'what would success', 'what is the problem', "what's the problem", 'tell me about', 'what do you want', 'what are you hoping'],
  'ask-impact': ['what happens when', 'what happens if', 'what does it cost you', 'what does that cost', 'cost you', 'who feels', 'who notices', 'what is the impact', "what's the impact", 'how often', 'how bad', 'what does a slow'],
  'ask-dependency': ['depend', 'rely on', 'relies on', 'which partner', 'which provider', 'who is the', 'who are the', 'where are they', 'where do they', 'where is that', 'what path', 'which path', 'how does it get', 'how many clouds', 'how many partners', 'where does that go', 'where does it go', 'hosted'],
  'ask-stakeholders': ['who else', 'who would have to agree', 'who needs to agree', 'who owns', 'who should be in the room', 'in the room', 'who decides', 'who signs', 'your team', 'network team', 'procurement'],
  'explore-connection': ['shorter way', 'more direct', 'direct path', 'direct route', 'private path', 'private route', 'private connection', 'connect directly', 'connected directly', 'meet directly', 'one place', 'worth looking', 'worth exploring', 'explore', 'look at together', 'look at where'],
  'compare-honestly': ['how many of those', 'how many links', 'how many would', 'for one cloud', 'works well for', 'works for one', 'each cloud', 'every cloud', 'all three', 'compared with', 'compare that', 'side by side', 'both options'],
  'cost-value': ['real price', 'get you a price', 'a quote', 'set it against', 'set against', 'what you pay today', 'paying today', 'what it costs you today', 'worth it', 'comparison', 'business case', 'your own numbers', 'your numbers', 'your contract'],
  'offer-verify': ['verify', 'confirm', 'check whether', 'check which', 'check that', 'need to check', 'find out', 'before i promise', 'before we promise', 'before promising', 'no promises', 'cannot promise', "can't promise", 'test one', 'test it', 'a test', 'pilot', 'measure', 'map your', 'validate', 'make sure'],
  acknowledge: ['you are right', "you're right", 'fair', 'it does work', 'that works', 'it works', 'makes sense', 'i understand', 'understood', 'nothing wrong with', 'not a bad', 'good point', 'i do not know your', "i don't know your"],
  fact: ['did you know', 'same facility', 'same building', 'same data cent', 'next door'],
  pitch: ['our platform', 'our product', 'our solution', 'we have a product', 'we have a platform', 'we offer', 'we sell', 'features', 'brochure', 'send a quote', 'send you a quote', 'order form', 'let me show you our', 'demo of our'],
  promise: ['guarantee', 'will be faster', 'will cut', 'will eliminate', 'will fix', 'will make', 'definitely', 'trust me', 'pays for itself', 'i promise', 'we promise', 'no doubt', 'certainly will'],
  dismiss: ['unreliable', 'not secure', 'insecure', 'not reliable', 'should not run', "shouldn't run", 'is slow', 'are slow', 'too slow', 'expensive', 'bad idea', 'is wrong', 'outdated', 'cannot be trusted', "can't be trusted"],
};

/** Moves that mean the opposite when they are denied: "I cannot guarantee that" is not a promise. */
const DENIABLE: ReadonlySet<Move> = new Set<Move>(['promise', 'pitch', 'dismiss']);
const DENIALS = ['not', "n't", 'cannot', 'never', 'without', 'no', 'nothing', 'nobody', 'before'];

/** Lower case, plain quotes, and every break between clauses turned into a lone "|". */
const normalise = (text: string): string =>
  ` ${text
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[.,;:!]+|\?(?=\s|$)/g, (mark) => (mark.startsWith('?') ? '? | ' : ' | '))
    .replace(/[^a-z0-9'?| ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;

/** Words that start a new thought: a denial before one does not reach past it. */
const TURNS = new Set(['|', 'but', 'however', 'though', 'although', 'because', 'so', 'then', 'yet']);

/**
 * Whether the words before a match deny it: "I am not here to tell you about our platform".
 * It looks back through the same clause only, and no further than seven words, so that
 * "It is not cheap, but our platform will fix it" is still heard as a pitch.
 */
function denied(text: string, at: number): boolean {
  const words = text.slice(0, at).trim().split(' ');
  const clause: string[] = [];
  for (let i = words.length - 1; i >= 0 && clause.length < 7; i -= 1) {
    if (TURNS.has(words[i])) break;
    clause.push(words[i]);
  }
  return clause.some((w) => DENIALS.some((d) => w === d || (d === "n't" && w.endsWith("n't"))));
}

/** How strongly a line of text reads as a given reply. Zero means not at all. */
export function strength(text: string, reply: Reply): number {
  const t = normalise(text);
  let score = 0;
  const count = (cue: string, weight: number): void => {
    const at = t.indexOf(cue.toLowerCase());
    if (at < 0) return;
    if (DENIABLE.has(reply.move) && denied(t, at)) return;
    score += weight;
  };
  for (const cue of MOVE_CUES[reply.move]) count(cue, 1);
  // Words an author gave for this reply in this scenario say more than the general ones.
  for (const cue of reply.cues ?? []) count(cue, 2);
  return score;
}

/**
 * Which of the replies on offer a typed line most resembles, or null if none. On a tie, a
 * question or an offer wins over a pitch, a promise or a dismissal: a line that could be read
 * either way is given the benefit of the doubt. Otherwise the reply listed first wins, so an
 * author lists first the one they most want recognised.
 */
export function understand(text: string, replies: readonly Reply[]): Reply | null {
  if (text.trim().length < 3) return null;
  let best: Reply | null = null;
  let top = 0;
  for (const reply of replies) {
    const s = strength(text, reply);
    if (s > top || (s === top && s > 0 && best && DENIABLE.has(best.move) && !DENIABLE.has(reply.move))) {
      top = s;
      best = reply;
    }
  }
  return best;
}
