/**
 * Understanding what the player asked Quinn for.
 *
 * This is deliberately small and local: no model, no network. A request is matched against
 * the handful of things Quinn can actually do, and anything else is honestly "unknown".
 * A live voice agent would replace this file, not the gateway behind it.
 */
export type Intent =
  | { type: 'load'; program: string }
  | { type: 'unload' }
  | { type: 'reset' }
  | { type: 'list' }
  | { type: 'hint' }
  | { type: 'quiet' }
  | { type: 'recall' }
  // Requests that only mean something inside a quest. The quest decides whether to honour them.
  | { type: 'lens'; on: boolean }
  | { type: 'send'; mode: 'current' | 'existing' }
  | { type: 'inspect'; entity: string }
  | { type: 'connect'; entity: string }
  | { type: 'seller' }
  | { type: 'unknown' };

export interface ProgramWords {
  id: string;
  /** Words or phrases that mean this program. Lower case. */
  words: string[];
  /**
   * Words that mean this program only while the player is standing in it. Inside the
   * Invisible City, "the city" is the one around them, not a request for a different one.
   */
  here?: string[];
}

/** How each loadable program may be referred to. */
export const PROGRAM_WORDS: ProgramWords[] = [
  {
    id: 'city',
    words: ['interconnection', 'simulation', 'city', 'metropolis', 'town', 'exercise', 'districts', 'threads', 'miniature city', 'small city', 'little city', 'model city', 'city in small', 'first city', 'other city', 'city of threads'],
  },
  {
    id: 'colonnade',
    words: ['colonnade', 'frames', 'arches', 'arch', 'gallery', 'corridor', 'hall', 'columns', 'architecture', 'somewhere to stand', 'something to look at'],
  },
  {
    id: 'atrium',
    words: ['atrium', 'possible', 'possibilities', 'tour', 'show me around', 'look around', 'what this place can do', 'showcase', 'welcome'],
  },
  {
    id: 'invisible-city',
    words: ['invisible city', 'invisible', 'business', 'what you found', 'quest', 'first quest', 'quest one', 'quest 001'],
    here: ['city', 'simulation', 'exercise', 'town', 'metropolis'],
  },
];

/** How the things inside a quest may be referred to. The quest refuses any it does not have. */
export const ENTITY_WORDS: ProgramWords[] = [
  { id: 'meridian', words: ['meridian', 'my company', 'our company', 'my tower', 'our tower', 'headquarters'] },
  { id: 'payments', words: ['payment processor', 'processor', 'payment partner', 'payments partner', 'payment provider', 'next door', 'payment'] },
  { id: 'cloud', words: ['cloud'] },
  { id: 'recovery', words: ['recovery', 'disaster', 'backup'] },
  { id: 'ai', words: ['ai', 'artificial intelligence'] },
  { id: 'transit_a', words: ['first network', 'first segment', 'first relay', 'network segment', 'segment', 'relay', 'transit'] },
  { id: 'transit_b', words: ['second network', 'second segment', 'second relay', 'other network', 'other relay'] },
];

const normalise = (text: string): string =>
  ` ${text
    .toLowerCase()
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;

const has = (text: string, phrases: string[]): boolean => phrases.some((p) => text.includes(` ${p} `) || text.includes(` ${p}s `));

const UNLOAD = ['unload', 'take it away', 'take it all away', 'take everything away', 'take that away', 'send it away', 'put it away', 'make it disappear', 'take me back', 'go back', 'back to white', 'white world', 'white space', 'just white', 'stop the simulation', 'get rid of', 'make it go away', 'clear it', 'clear this', 'clear everything', 'clear the world'];
// Everyday words that only mean "take it away" when little else is said, or when they are
// said of the whole place. "Close the card" and "the end of the route" are about other things.
const UNLOAD_LOOSE = ['clear', 'remove', 'empty', 'close', 'exit', 'leave', 'end', 'blank'];
const WHOLE = ['it', 'this', 'that', 'everything', 'all', 'the world', 'the place', 'the program', 'here'];
const PARTS = ['card', 'panel', 'box', 'menu', 'window', 'caption', 'captions', 'route', 'line', 'list'];
const RESET = ['reset', 'start over', 'start again', 'start it again', 'start it over', 'play it again', 'play again', 'begin again', 'from the beginning', 'restart', 'again from the start', 'disconnect', 'undo everything'];
const THREADS = ['thread', 'connection', 'link', 'line'];
const LIST = ['what can you', 'what can i', 'what do you have', "what's available", 'what is available', 'what else', 'options', 'list', 'menu', 'show me what'];
const HINT = ['hint', 'help', 'stuck', 'what do i do', 'what now', 'what next', 'what should i', 'clue', 'how do i', "i don't know", 'lost'];
const QUIET = ['be quiet', 'stay quiet', 'shut up', 'stop talking', 'leave me alone', 'go away', 'silence', 'hush'];
const RECALL = ['come back', 'come here', 'where are you', 'talk to me'];
const LENS_OFF = ['off', 'hide', 'remove', 'close', 'without', 'deactivate', 'disable', 'stop', 'away'];
const PAYMENT = ['payment', 'transaction', 'request', 'packet', 'route'];
const SEND = ['send', 'resend', 'replay', 'follow', 'run', 'again', 'trace', 'show', 'watch'];
const OLD_WAY = ['old way', 'old route', 'existing', 'original', 'long way', 'used to', 'before'];
const SELLER = ['seller', 'bigger picture', 'step back', 'zoom out', 'wider', 'whole ecosystem', 'see like'];
const LINKING = ['connect', 'link', 'join', 'activate', 'disconnect', 'unlink', 'remove', 'take away'];

/** The longest phrase in `lists` that the text contains, so "payment processor" beats "payment". */
function longest(text: string, lists: readonly ProgramWords[]): string | null {
  let best: { id: string; length: number } | null = null;
  for (const item of lists) {
    for (const word of item.words) {
      if (has(text, [word]) && (!best || word.length > best.length)) best = { id: item.id, length: word.length };
    }
  }
  return best ? best.id : null;
}

/**
 * Turns a typed or spoken request into one of the things Quinn can do.
 * `programs` lists what may be loaded; a request for anything else is unknown.
 */
export function parseRequest(
  raw: string,
  allPrograms: readonly ProgramWords[] = PROGRAM_WORDS,
  entities: readonly ProgramWords[] = ENTITY_WORDS,
  /** The program the player is standing in, if any: it decides what "the city" means. */
  loaded: string | null = null,
): Intent {
  const text = normalise(raw);
  if (text.trim().length === 0) return { type: 'unknown' };
  const here = allPrograms.find((p) => p.id === loaded)?.here ?? [];
  const programs = allPrograms.map((p) => (p.id === loaded ? { ...p, words: [...p.words, ...here] } : { ...p, words: p.words.filter((w) => !here.includes(w)) }));
  const words = text.trim().split(' ').length;

  if (has(text, QUIET)) return { type: 'quiet' };
  if (has(text, RECALL)) return { type: 'recall' };

  // Inside a quest: the Lens, the payment request, stepping back.
  if (has(text, ['lens'])) return { type: 'lens', on: !has(text, LENS_OFF) };
  if (has(text, PAYMENT) && has(text, SEND)) return { type: 'send', mode: has(text, OLD_WAY) ? 'existing' : 'current' };
  if (has(text, SELLER)) return { type: 'seller' };

  const program = longest(text, programs);
  const entity = program ? null : longest(text, entities);
  // Naming something and a way of joining it asks to consider that connection, whichever way.
  if (entity && has(text, LINKING)) return { type: 'connect', entity };

  // "Clear the threads" resets the exercise; "clear it" or "clear the city" takes it away.
  const mentionsThreads = has(text, THREADS);
  if (has(text, RESET) || (mentionsThreads && has(text, ['clear', 'remove', 'cut', 'take away', 'undo']))) return { type: 'reset' };
  if (has(text, UNLOAD)) return { type: 'unload' };
  // The loose words count when they are nearly all that was said, when they are said of the
  // whole place ("end this", "close it all") or of a program by name.
  const ofTheWhole = UNLOAD_LOOSE.some((verb) => WHOLE.some((whole) => text.includes(` ${verb} ${whole} `)));
  if (has(text, UNLOAD_LOOSE) && !has(text, PARTS) && (words <= 3 || ofTheWhole || program !== null)) return { type: 'unload' };

  if (has(text, LIST) && !program) return { type: 'list' };
  if (has(text, HINT)) return { type: 'hint' };
  if (program) return { type: 'load', program };
  // Naming something with nothing else to go on means: show me that.
  if (entity) return { type: 'inspect', entity };
  if (has(text, LIST)) return { type: 'list' };
  return { type: 'unknown' };
}
