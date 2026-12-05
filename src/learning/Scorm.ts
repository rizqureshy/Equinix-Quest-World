import { STORY_ELEMENTS } from '../quests/001-invisible-city/scenario';
import { ACTIVITIES, type LearningRecord, type LearningState } from './LearningRecord';

/**
 * Reporting to a learning system, by the SCORM standard (1.2 and 2004).
 *
 * A learning system that launches a course puts an object named `API` (1.2) or
 * `API_1484_11` (2004) on a window above the course. If one is there, completion is reported
 * to it. If none is there, which is every ordinary visit, nothing is reported to anyone: there
 * is no address, no key and no request in this file, only calls on an object the launching
 * system put in the page.
 *
 * What is reported: whether the course is complete, which activities were done, which of the
 * five elements practice touched, and the time spent. No score is set, and nothing typed.
 */
export interface Scorm12 {
  LMSInitialize(arg: string): string;
  LMSGetValue(key: string): string;
  LMSSetValue(key: string, value: string): string;
  LMSCommit(arg: string): string;
  LMSFinish(arg: string): string;
}
export interface Scorm2004 {
  Initialize(arg: string): string;
  GetValue(key: string): string;
  SetValue(key: string, value: string): string;
  Commit(arg: string): string;
  Terminate(arg: string): string;
}
export type Found = { version: '1.2'; api: Scorm12 } | { version: '2004'; api: Scorm2004 };

type Frame = { parent?: unknown; opener?: unknown; API?: unknown; API_1484_11?: unknown };

const look = (w: Frame): Found | null => {
  try {
    const later = w.API_1484_11 as Scorm2004 | undefined;
    if (later && typeof later.Initialize === 'function') return { version: '2004', api: later };
    const earlier = w.API as Scorm12 | undefined;
    if (earlier && typeof earlier.LMSInitialize === 'function') return { version: '1.2', api: earlier };
  } catch {
    // A window from another site cannot be read. It is not our learning system.
  }
  return null;
};

/** Looks for a learning system's API on this window, the ones above it, and the one that opened it. */
export function findApi(start: Frame): Found | null {
  let w: Frame | undefined = start;
  for (let depth = 0; w && depth < 10; depth += 1) {
    const found = look(w);
    if (found) return found;
    let up: Frame | undefined;
    try {
      up = w.parent as Frame | undefined;
    } catch {
      up = undefined;
    }
    if (!up || up === w) break;
    w = up;
  }
  try {
    const opener = start.opener as Frame | undefined;
    // The window that opened this one, and the ones above it. Its own opener is not followed.
    if (opener) return look(opener) ?? findApi({ parent: opener.parent });
  } catch {
    // As above.
  }
  return null;
}

const two = (n: number): string => String(n).padStart(2, '0');
/** SCORM 1.2 wants HHHH:MM:SS; 2004 wants an ISO 8601 duration. */
export const time12 = (s: number): string => `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
export const time2004 = (s: number): string => `PT${s}S`;

/** Tells a learning system what the record holds, each time it changes and when the page closes. */
export class ScormReporter {
  readonly version: Found['version'];
  private open = false;
  private last = '';

  constructor(
    private found: Found,
    private record: LearningRecord,
  ) {
    this.version = found.version;
    this.open = (found.version === '1.2' ? found.api.LMSInitialize('') : found.api.Initialize('')) !== 'false';
    if (!this.open) return;
    this.write(record.state);
    record.onChange((state) => this.write(state));
  }

  get connected(): boolean {
    return this.open;
  }

  private set(key: string, value: string): void {
    if (this.found.version === '1.2') this.found.api.LMSSetValue(key, value);
    else this.found.api.SetValue(key, value);
  }

  private get(key: string): string {
    return this.found.version === '1.2' ? this.found.api.LMSGetValue(key) : this.found.api.GetValue(key);
  }

  private write(state: LearningState): void {
    if (!this.open) return;
    const early = this.found.version === '1.2';
    const statusKey = early ? 'cmi.core.lesson_status' : 'cmi.completion_status';
    // A course completed on an earlier visit stays completed, whatever happens in this one.
    const before = this.get(statusKey);
    const already = before === 'completed' || before === 'passed';
    const status = state.complete || already ? 'completed' : 'incomplete';
    const objectives = [
      ...ACTIVITIES.map((a) => ({ id: `activity.${a}`, met: state.done.includes(a) })),
      ...STORY_ELEMENTS.map((e) => ({ id: `element.${e}`, met: state.elements[e] })),
    ];
    // Nothing is sent again unless something changed: time alone is written when the page closes.
    const key = `${status}|${objectives.map((o) => (o.met ? 1 : 0)).join('')}`;
    if (key === this.last) return;
    this.last = key;
    this.set(statusKey, status);
    objectives.forEach((o, n) => {
      this.set(`cmi.objectives.${n}.id`, o.id);
      this.set(early ? `cmi.objectives.${n}.status` : `cmi.objectives.${n}.completion_status`, o.met ? 'completed' : 'incomplete');
    });
    if (this.found.version === '1.2') this.found.api.LMSCommit('');
    else this.found.api.Commit('');
  }

  /** The page is closing: the time spent is written and the session is ended. Safe to call twice. */
  finish(): void {
    if (!this.open) return;
    const seconds = this.record.state.seconds;
    if (this.found.version === '1.2') {
      this.found.api.LMSSetValue('cmi.core.session_time', time12(seconds));
      this.found.api.LMSCommit('');
      this.found.api.LMSFinish('');
    } else {
      this.found.api.SetValue('cmi.session_time', time2004(seconds));
      this.found.api.SetValue('cmi.exit', 'suspend');
      this.found.api.Commit('');
      this.found.api.Terminate('');
    }
    this.open = false;
  }
}
