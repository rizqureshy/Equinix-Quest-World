import { describe, expect, it } from 'vitest';
import { EventBus, type WorldEvents } from '../src/core/EventBus';
import { QuestRuntime, validateManifest, type QuestManifest } from '../src/core/QuestRuntime';
import voiceIndex from '../public/assets/voice/quinn.json';
import { genesisManifest } from '../src/quests/000-genesis/manifest';

const make = () => {
  const bus = new EventBus<WorldEvents>();
  const events: string[] = [];
  bus.on('quest:state', (e) => events.push(`${e.from}>${e.to}`));
  bus.on('quest:complete', () => events.push('complete'));
  return { quest: new QuestRuntime(genesisManifest, bus), events };
};

/** Ask for the simulation, take a thread, and land the last one that joins everything. */
const TO_AWAKE = ['simulation-loaded', 'take-thread', 'all-connected'];

describe('Genesis manifest', () => {
  it('is internally consistent', () => {
    expect(() => validateManifest(genesisManifest)).not.toThrow();
  });

  it('rejects a transition to an undefined state', () => {
    const broken: QuestManifest = {
      ...genesisManifest,
      states: { ...genesisManifest.states, canvas: { ...genesisManifest.states.canvas, on: { 'simulation-loaded': 'nowhere' } } },
    };
    expect(() => validateManifest(broken)).toThrow(/undefined state "nowhere"/);
  });

  it('rejects a hint that points at something the state does not expose', () => {
    const broken: QuestManifest = {
      ...genesisManifest,
      states: {
        ...genesisManifest.states,
        canvas: { ...genesisManifest.states.canvas, hints: [{ text: 'x', action: { type: 'highlight', target: 'exchange' } }] },
      },
    };
    expect(() => validateManifest(broken)).toThrow(/not a destination/);
  });

  it('gives every state a hint ladder, so the player can never be left stuck', () => {
    for (const [id, state] of Object.entries(genesisManifest.states)) {
      expect(state.hints.length, id).toBeGreaterThanOrEqual(2);
    }
  });

  it('begins in the empty Canvas, where there is nothing to point at or use', () => {
    expect(genesisManifest.initialState).toBe('canvas');
    expect(genesisManifest.states.canvas.destinations).toEqual([]);
    expect(genesisManifest.states.canvas.interactions).toEqual([]);
    expect(genesisManifest.returnDestination).toBe('canvas');
  });

  it('lets the simulation be taken away from every state it can be in', () => {
    for (const id of ['quiet', 'carrying', 'awake']) {
      expect(genesisManifest.states[id].on['simulation-unloaded'], id).toBe('canvas');
    }
  });

  it('has a recorded take for every line and hint Quinn can say', () => {
    const index: { lines: { text: string; start: number; duration: number }[] } = voiceIndex;
    const recorded = new Map(index.lines.map((l) => [l.text, l]));
    const spoken = [
      ...Object.values(genesisManifest.lines).flat(),
      ...Object.values(genesisManifest.states).flatMap((s) => s.hints.map((h) => h.text)),
    ];
    expect(spoken.filter((text) => !recorded.has(text))).toEqual([]);
    // And nothing left over from an earlier script.
    expect(index.lines.map((l) => l.text).filter((text) => !spoken.includes(text))).toEqual([]);
    for (const clip of index.lines) {
      expect(clip.start).toBeGreaterThanOrEqual(0);
      expect(clip.duration).toBeGreaterThan(0.2);
    }
  });

  it('has a line for every answer the operator can give', () => {
    const needed = [
      'load-city', 'load-colonnade', 'city-ready', 'colonnade-ready', 'clearing', 'cleared', 'threads-cleared',
      'op-busy', 'op-already', 'op-nothing', 'op-nothing-to-reset', 'op-unknown', 'op-list', 'op-unheard',
      'dismissed', 'recalled', 'nothing-to-add',
    ];
    expect(needed.filter((key) => !genesisManifest.lines[key]?.length)).toEqual([]);
  });
});

describe('QuestRuntime', () => {
  it('follows the intended path to completion', () => {
    const { quest, events } = make();
    expect(quest.state).toBe('canvas');
    for (const e of TO_AWAKE) expect(quest.dispatch(e)).toBe(true);
    expect(quest.state).toBe('awake');
    expect(quest.isComplete).toBe(true);
    expect(events).toEqual(['canvas>quiet', 'quiet>carrying', 'carrying>awake', 'complete']);
  });

  it('refuses events the current state does not allow', () => {
    const { quest, events } = make();
    for (const e of ['take-thread', 'all-connected', 'settle', 'threads-cleared', 'simulation-unloaded']) {
      expect(quest.dispatch(e)).toBe(false);
    }
    expect(quest.state).toBe('canvas');
    expect(events).toEqual([]);
  });

  it('treats inherited object property names as unknown events', () => {
    const { quest } = make();
    for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(quest.can(name)).toBe(false);
      expect(quest.dispatch(name)).toBe(false);
    }
    expect(quest.state).toBe('canvas');
  });

  it('cannot reach completion without carrying a thread', () => {
    const { quest } = make();
    quest.dispatch('simulation-loaded');
    expect(quest.dispatch('all-connected')).toBe(false);
    expect(quest.state).toBe('quiet');
  });

  it('settles back to quiet while places are still out of reach', () => {
    const { quest } = make();
    quest.dispatch('simulation-loaded');
    quest.dispatch('take-thread');
    expect(quest.allows('connect-thread')).toBe(true);
    expect(quest.allows('drop-thread')).toBe(true);
    quest.dispatch('settle');
    expect(quest.state).toBe('quiet');
    expect(quest.allows('take-thread')).toBe(true);
  });

  it('is reversible after completion and remembers that it was completed', () => {
    const { quest, events } = make();
    for (const e of [...TO_AWAKE, 'take-thread', 'settle']) quest.dispatch(e);
    expect(quest.state).toBe('quiet');
    expect(quest.isComplete).toBe(false);
    expect(quest.hasCompleted).toBe(true);
    // Completing a second time does not announce completion again.
    for (const e of ['take-thread', 'all-connected']) quest.dispatch(e);
    expect(events.filter((e) => e === 'complete').length).toBe(1);
  });

  it('returns to the empty Canvas when the simulation is taken away, from anywhere', () => {
    for (const path of [['simulation-loaded'], ['simulation-loaded', 'take-thread'], TO_AWAKE]) {
      const { quest } = make();
      for (const e of path) quest.dispatch(e);
      expect(quest.dispatch('simulation-unloaded')).toBe(true);
      expect(quest.state).toBe('canvas');
      // And it can be asked for again.
      expect(quest.dispatch('simulation-loaded')).toBe(true);
    }
  });

  it('clearing the threads puts the city back to quiet without unloading it', () => {
    const { quest } = make();
    for (const e of TO_AWAKE) quest.dispatch(e);
    expect(quest.dispatch('threads-cleared')).toBe(true);
    expect(quest.state).toBe('quiet');
  });

  it('hands out hints in order and never skips ahead', () => {
    const { quest } = make();
    quest.dispatch('simulation-loaded');
    const hints = genesisManifest.states.quiet.hints;
    // Asking for the strongest hint first still yields the gentlest.
    expect(quest.takeHint(3)).toEqual({ level: 1, hint: hints[0] });
    expect(quest.takeHint()).toEqual({ level: 2, hint: hints[1] });
    expect(quest.takeHint()).toEqual({ level: 3, hint: hints[2] });
    // Exhausted: repeats the last one rather than inventing more.
    expect(quest.takeHint()).toEqual({ level: 3, hint: hints[2] });
    expect(quest.hintsDelivered).toBe(3);
    // An earlier hint can be asked for again.
    expect(quest.takeHint(1)).toEqual({ level: 1, hint: hints[0] });
    expect(quest.hintsDelivered).toBe(3);
  });

  it('tracks hints per state', () => {
    const { quest } = make();
    expect(quest.takeHint()?.level).toBe(1);
    quest.dispatch('simulation-loaded');
    expect(quest.hintsDelivered).toBe(0);
    quest.takeHint();
    quest.dispatch('take-thread');
    expect(quest.hintsDelivered).toBe(0);
  });

  it('reset returns to a clean first visit', () => {
    const { quest } = make();
    for (const e of TO_AWAKE) quest.dispatch(e);
    quest.reset();
    expect(quest.state).toBe('canvas');
    expect(quest.hasCompleted).toBe(false);
  });
});
