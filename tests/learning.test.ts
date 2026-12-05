import { describe, expect, it } from 'vitest';
import { LearningRecord, REQUIRED } from '../src/learning/LearningRecord';
import { ScormReporter, findApi, time12, time2004, type Scorm12, type Scorm2004 } from '../src/learning/Scorm';

const fake12 = (start: Record<string, string> = {}) => {
  const values: Record<string, string> = { ...start };
  const calls: string[] = [];
  const api: Scorm12 = {
    LMSInitialize: () => (calls.push('init'), 'true'),
    LMSGetValue: (k) => values[k] ?? '',
    LMSSetValue: (k, v) => ((values[k] = v), calls.push(`set ${k}=${v}`), 'true'),
    LMSCommit: () => (calls.push('commit'), 'true'),
    LMSFinish: () => (calls.push('finish'), 'true'),
  };
  return { api, values, calls };
};
const fake2004 = () => {
  const values: Record<string, string> = {};
  const calls: string[] = [];
  const api: Scorm2004 = {
    Initialize: () => (calls.push('init'), 'true'),
    GetValue: (k) => values[k] ?? '',
    SetValue: (k, v) => ((values[k] = v), 'true'),
    Commit: () => (calls.push('commit'), 'true'),
    Terminate: () => (calls.push('terminate'), 'true'),
  };
  return { api, values, calls };
};

describe('The learning record', () => {
  it('starts with nothing done', () => {
    const r = new LearningRecord();
    expect(r.state).toMatchObject({ done: [], conversations: 0, complete: false });
    expect(Object.values(r.state.elements)).toEqual([false, false, false, false, false]);
  });

  it('is complete once the simulation is finished and one conversation has been played to an end', () => {
    expect(REQUIRED).toEqual(['invisible-city', 'practice']);
    const r = new LearningRecord();
    r.finish('invisible-city');
    expect(r.complete).toBe(false);
    r.practised(['need']);
    expect(r.complete).toBe(true);
    expect(r.state.done).toEqual(['invisible-city', 'practice']);
  });

  it('counts a conversation that stalled: practice is not a test', () => {
    const r = new LearningRecord();
    r.finish('invisible-city');
    r.practised([]);
    expect(r.complete).toBe(true);
    expect(r.state.conversations).toBe(1);
  });

  it('adds up the elements touched across conversations, and never takes one away', () => {
    const r = new LearningRecord();
    r.practised(['need', 'dependency']);
    r.practised(['verify']);
    expect(r.state.elements).toEqual({ need: true, dependency: true, connection: false, outcome: false, verify: true });
    expect(r.state.conversations).toBe(2);
  });

  it('holds facts only: no words, no score, no rank', () => {
    const r = new LearningRecord();
    r.practised(['need']);
    expect(Object.keys(r.state).sort()).toEqual(['complete', 'conversations', 'done', 'elements', 'seconds']);
    expect(JSON.stringify(r.state)).not.toMatch(/score|grade|rank|text|transcript/i);
  });

  it('tells listeners when something changes, and only then', () => {
    const r = new LearningRecord();
    let heard = 0;
    r.onChange(() => (heard += 1));
    r.finish('debrief');
    r.finish('debrief');
    expect(heard).toBe(1);
  });

  it('measures time from when it began', () => {
    let t = 1000;
    const r = new LearningRecord(() => t);
    t += 125_400;
    expect(r.state.seconds).toBe(125);
  });
});

describe('Finding a learning system', () => {
  it('finds none on an ordinary page', () => {
    const page: Record<string, unknown> = {};
    page.parent = page;
    expect(findApi(page)).toBeNull();
  });

  it('finds one on the window above, and prefers the newer standard', () => {
    const { api } = fake12();
    const top: Record<string, unknown> = { API: api };
    top.parent = top;
    expect(findApi({ parent: { parent: top } })?.version).toBe('1.2');
    top.API_1484_11 = fake2004().api;
    expect(findApi({ parent: top })?.version).toBe('2004');
  });

  it('finds one on the window that opened it', () => {
    const { api } = fake12();
    const opener: Record<string, unknown> = { API: api };
    opener.parent = opener;
    const page: Record<string, unknown> = { opener };
    page.parent = page;
    expect(findApi(page)?.version).toBe('1.2');
  });

  it('is not fooled by something else that happens to be called API', () => {
    const top: Record<string, unknown> = { API: { hello: 1 } };
    top.parent = top;
    expect(findApi(top)).toBeNull();
  });

  it('gives up quietly on a window it is not allowed to read', () => {
    const locked = new Proxy({}, { get: () => { throw new Error('cross-origin'); } });
    expect(findApi({ parent: locked })).toBeNull();
  });
});

describe('Reporting to a learning system', () => {
  it('says "incomplete" at the start and "completed" when the course is done', () => {
    const lms = fake12();
    const record = new LearningRecord();
    const reporter = new ScormReporter({ version: '1.2', api: lms.api }, record);
    expect(reporter.connected).toBe(true);
    expect(lms.values['cmi.core.lesson_status']).toBe('incomplete');
    record.finish('invisible-city');
    expect(lms.values['cmi.core.lesson_status']).toBe('incomplete');
    record.practised(['need', 'verify']);
    expect(lms.values['cmi.core.lesson_status']).toBe('completed');
  });

  it('reports each activity and each element as an objective, done or not', () => {
    const lms = fake12();
    const record = new LearningRecord();
    new ScormReporter({ version: '1.2', api: lms.api }, record);
    record.practised(['need']);
    const ids = Object.entries(lms.values).filter(([k]) => k.endsWith('.id')).map(([, v]) => v);
    expect(ids).toEqual(['activity.invisible-city', 'activity.practice', 'activity.debrief', 'activity.tour', 'element.need', 'element.dependency', 'element.connection', 'element.outcome', 'element.verify']);
    expect(lms.values['cmi.objectives.1.status']).toBe('completed');
    expect(lms.values['cmi.objectives.4.status']).toBe('completed');
    expect(lms.values['cmi.objectives.5.status']).toBe('incomplete');
  });

  it('never sets a score, and sends nothing that was typed', () => {
    const lms = fake12();
    const record = new LearningRecord();
    const reporter = new ScormReporter({ version: '1.2', api: lms.api }, record);
    record.finish('invisible-city');
    record.practised(['need']);
    reporter.finish();
    const keys = Object.keys(lms.values);
    expect(keys.some((k) => /score|comments|interactions|suspend_data|student_/.test(k))).toBe(false);
    expect(keys.every((k) => /^cmi\.(core\.(lesson_status|session_time)|objectives\.\d+\.(id|status))$/.test(k))).toBe(true);
  });

  it('does not undo a completion from an earlier visit', () => {
    const lms = fake12({ 'cmi.core.lesson_status': 'completed' });
    new ScormReporter({ version: '1.2', api: lms.api }, new LearningRecord());
    expect(lms.values['cmi.core.lesson_status']).toBe('completed');
  });

  it('writes only when something has changed, then the time once at the end', () => {
    const lms = fake12();
    let t = 0;
    const record = new LearningRecord(() => t);
    const reporter = new ScormReporter({ version: '1.2', api: lms.api }, record);
    const commits = (): number => lms.calls.filter((c) => c === 'commit').length;
    expect(commits()).toBe(1);
    record.finish('tour');
    expect(commits()).toBe(2);
    t = 3_725_000;
    reporter.finish();
    reporter.finish();
    expect(lms.values['cmi.core.session_time']).toBe('01:02:05');
    expect(lms.calls.filter((c) => c === 'finish').length).toBe(1);
    record.finish('debrief');
    expect(commits()).toBe(3);
  });

  it('speaks the 2004 standard too', () => {
    const lms = fake2004();
    let t = 0;
    const record = new LearningRecord(() => t);
    const reporter = new ScormReporter({ version: '2004', api: lms.api }, record);
    record.finish('invisible-city');
    record.practised(['need']);
    t = 90_000;
    reporter.finish();
    expect(lms.values['cmi.completion_status']).toBe('completed');
    expect(lms.values['cmi.objectives.4.completion_status']).toBe('completed');
    expect(lms.values['cmi.session_time']).toBe('PT90S');
    expect(lms.calls.at(-1)).toBe('terminate');
    expect(Object.keys(lms.values).some((k) => /score/.test(k))).toBe(false);
  });

  it('stays silent if the learning system refuses to start', () => {
    const lms = fake12();
    lms.api.LMSInitialize = () => 'false';
    const reporter = new ScormReporter({ version: '1.2', api: lms.api }, new LearningRecord());
    expect(reporter.connected).toBe(false);
    expect(Object.keys(lms.values)).toEqual([]);
  });

  it('formats time the way each standard asks', () => {
    expect(time12(59)).toBe('00:00:59');
    expect(time12(3600 * 12 + 61)).toBe('12:01:01');
    expect(time2004(0)).toBe('PT0S');
  });
});
