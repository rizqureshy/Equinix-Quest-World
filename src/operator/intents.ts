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
  | { type: 'unknown' };

export interface ProgramWords {
  id: string;
  /** Words or phrases that mean this program. Lower case. */
  words: string[];
}

/** How each loadable program may be referred to. */
export const PROGRAM_WORDS: ProgramWords[] = [
  {
    id: 'city',
    words: ['interconnection', 'simulation', 'city', 'invisible city', 'metropolis', 'town', 'quest', 'exercise', 'network', 'districts'],
  },
  {
    id: 'colonnade',
    words: ['colonnade', 'frames', 'arches', 'arch', 'gallery', 'corridor', 'hall', 'columns', 'architecture', 'somewhere to stand', 'something to look at'],
  },
];

const normalise = (text: string): string =>
  ` ${text
    .toLowerCase()
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;

const has = (text: string, phrases: string[]): boolean => phrases.some((p) => text.includes(` ${p} `) || text.includes(` ${p}s `));

const UNLOAD = ['unload', 'clear', 'remove', 'take it away', 'take it all away', 'take everything away', 'take that away', 'send it away', 'put it away', 'make it disappear', 'take me back', 'go back', 'back to white', 'white world', 'white space', 'just white', 'empty', 'close', 'exit', 'leave', 'end', 'stop the simulation', 'get rid of', 'make it go away', 'blank'];
const RESET = ['reset', 'start over', 'start again', 'restart', 'again from the start', 'disconnect', 'undo everything'];
const THREADS = ['thread', 'connection', 'link', 'line'];
const LIST = ['what can you', 'what can i', 'what do you have', "what's available", 'what is available', 'what else', 'options', 'list', 'menu', 'show me what'];
const HINT = ['hint', 'help', 'stuck', 'what do i do', 'what now', 'what next', 'what should i', 'clue', 'how do i', "i don't know", 'lost'];
const QUIET = ['be quiet', 'stay quiet', 'shut up', 'stop talking', 'leave me alone', 'go away', 'silence', 'hush'];
const RECALL = ['come back', 'come here', 'where are you', 'talk to me'];

/**
 * Turns a typed or spoken request into one of the things Quinn can do.
 * `programs` lists what may be loaded; a request for anything else is unknown.
 */
export function parseRequest(raw: string, programs: readonly ProgramWords[] = PROGRAM_WORDS): Intent {
  const text = normalise(raw);
  if (text.trim().length === 0) return { type: 'unknown' };

  if (has(text, QUIET)) return { type: 'quiet' };
  if (has(text, RECALL)) return { type: 'recall' };

  // "Clear the threads" resets the exercise; "clear it" or "clear the city" takes it away.
  const mentionsThreads = has(text, THREADS);
  if (has(text, RESET) || (mentionsThreads && has(text, ['clear', 'remove', 'cut', 'take away', 'undo']))) return { type: 'reset' };
  if (has(text, UNLOAD)) return { type: 'unload' };

  // The longest matching name wins, so "invisible city" beats "city".
  let best: { id: string; length: number } | null = null;
  for (const program of programs) {
    for (const word of program.words) {
      if (has(text, [word]) && (!best || word.length > best.length)) best = { id: program.id, length: word.length };
    }
  }
  if (has(text, LIST) && !best) return { type: 'list' };
  if (has(text, HINT)) return { type: 'hint' };
  if (best) return { type: 'load', program: best.id };
  if (has(text, LIST)) return { type: 'list' };
  return { type: 'unknown' };
}
