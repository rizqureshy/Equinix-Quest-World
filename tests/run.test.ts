import { describe, expect, it } from 'vitest';
import { Run, RUN_PACE, RUN_SECONDS, clockText, runScript, type RunAct, type RunCue } from '../src/tour/Run';
import { genesisManifest } from '../src/quests/000-genesis/manifest';
import voiceIndex from '../public/assets/voice/quinn.json';

const make = () => {
  const log: string[] = [];
  const run = new Run({
    act: (a) => log.push(`act:${a}`),
    say: (k) => log.push(`say:${k}`),
    word: (w) => log.push(`word:${w}`),
    lift: (h) => log.push(`lift:${h}`),
    pan: (r) => log.push(`pan:${r}`),
    done: () => log.push('done'),
  });
  const play = (seconds: number): void => {
    for (let t = 0; t < seconds - 1e-9; t += 0.1) run.update(0.1);
  };
  return { run, log, play };
};
const acts = (cues: RunCue[]): RunAct[] => cues.flatMap((c) => (c.act ? [c.act] : []));

describe('The Run: its script', () => {
  it('lasts what its clock says, and every cue falls inside it, in order', () => {
    for (const named of [true, false]) {
      const cues = runScript(named);
      expect(cues[0].at).toBe(0);
      expect(cues.every((c, i) => i === 0 || c.at >= cues[i - 1].at), String(named)).toBe(true);
      expect(cues.at(-1)!.at).toBeLessThan(RUN_SECONDS);
    }
    expect(RUN_SECONDS).toBe(90);
    expect(genesisManifest.lines['run-start'][0]).toMatch(/ninety seconds/);
  });

  it('goes through the whole place: the city, the Lens, a connection, a conversation, the take-aways', () => {
    const done = acts(runScript(true));
    const order = ['city', 'send', 'lens', 'next-door', 'connect', 'send', 'seller', 'atrium', 'practice', 'debrief', 'stop-film', 'stop-library', 'stop-window', 'stop-trail', 'close'];
    let at = -1;
    for (const act of order) {
      at = done.indexOf(act as RunAct, at + 1);
      expect(at, act).toBeGreaterThan(-1);
    }
    // The conversation is given enough turns to reach its ending.
    expect(done.filter((a) => a === 'pick').length).toBeGreaterThanOrEqual(5);
  });

  it('leaves out the part that names products where no company is named', () => {
    const plain = acts(runScript(false));
    expect(plain).not.toContain('debrief');
    expect(plain).not.toContain('offering');
    expect(runScript(false).some((c) => c.say === 'run-names')).toBe(false);
  });

  it('has a line of Quinn\'s for every cue that speaks, each short enough to read in passing', () => {
    for (const cue of runScript(true)) {
      if (!cue.say) continue;
      const lines = genesisManifest.lines[cue.say];
      expect(lines?.length, cue.say).toBe(1);
      expect(lines[0].split(' ').length, cue.say).toBeLessThanOrEqual(12);
    }
  });

  it('gives each line time to be read before the next replaces it', () => {
    const spoken = runScript(true).filter((c) => c.say);
    for (let i = 1; i < spoken.length; i += 1) expect(spoken[i].at - spoken[i - 1].at, spoken[i].say).toBeGreaterThanOrEqual(2);
  });

  it('lets Quinn finish each recorded line before her next one starts, and before the clock runs out', () => {
    const takes = new Map(voiceIndex.sprites[0].lines.map((l) => [l.text, l.duration] as const));
    for (const named of [true, false]) {
      const spoken = runScript(named).filter((c) => c.say);
      for (const [i, cue] of spoken.entries()) {
        const text = genesisManifest.lines[cue.say!][0];
        const length = takes.get(text);
        expect(length, text).toBeDefined();
        const next = spoken[i + 1]?.at ?? RUN_SECONDS;
        expect(cue.at + length!, text).toBeLessThanOrEqual(next - 0.15);
      }
    }
  });

  it('claims no figure but its own length', () => {
    const text = Object.entries(genesisManifest.lines).filter(([k]) => k.startsWith('run-')).flatMap(([, l]) => l).join(' ');
    expect(text).not.toMatch(/\d/);
    expect(text).not.toMatch(/faster|cheaper|guarantee|percent|millisecond/i);
  });

  it('never turns the view fast, and hurries the world only modestly', () => {
    for (const cue of runScript(true)) if (cue.pan !== undefined) expect(Math.abs(cue.pan)).toBeLessThanOrEqual(0.06);
    expect(RUN_PACE).toBeGreaterThan(1);
    expect(RUN_PACE).toBeLessThanOrEqual(2);
  });
});

describe('The Run: its clock', () => {
  it('reads as minutes and seconds, and never below nothing', () => {
    expect(clockText(90)).toBe('1:30');
    expect(clockText(59.2)).toBe('1:00');
    expect(clockText(9.01)).toBe('0:10');
    expect(clockText(0)).toBe('0:00');
    expect(clockText(-3)).toBe('0:00');
  });

  it('fires the opening at once, then each cue as its time comes', () => {
    const { run, log, play } = make();
    run.start(runScript(true));
    expect(run.active).toBe(true);
    expect(log).toContain('say:run-start');
    expect(log).not.toContain('act:city');
    play(3);
    expect(log).toContain('act:city');
    expect(log).not.toContain('act:lens');
    expect(run.clock).toBe('1:27');
  });

  it('runs out after ninety seconds, says so once, and stops', () => {
    const { run, log, play } = make();
    run.start(runScript(true));
    play(RUN_SECONDS + 2);
    expect(log.filter((l) => l === 'done').length).toBe(1);
    expect(run.active).toBe(false);
    expect(run.remaining).toBe(0);
    expect(log.at(-1)).toBe('done');
    expect(log).toContain('word:Go');
  });

  it('can be held, and goes on from where it was', () => {
    const { run, log, play } = make();
    run.start(runScript(true));
    play(5);
    run.paused = true;
    const before = log.length;
    play(30);
    expect(log.length).toBe(before);
    expect(run.clock).toBe('1:25');
    run.paused = false;
    play(3);
    expect(log).toContain('act:send');
  });

  it('can be left at any moment, and then does nothing more', () => {
    const { run, log, play } = make();
    run.start(runScript(true));
    play(10);
    run.stop();
    const before = log.length;
    play(100);
    expect(log.length).toBe(before);
    expect(log).not.toContain('done');
  });
});
