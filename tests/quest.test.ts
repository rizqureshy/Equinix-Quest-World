import { describe, expect, it } from 'vitest';
import { EventBus, type WorldEvents } from '../src/core/EventBus';
import { QuestRuntime, validateManifest, type QuestManifest } from '../src/core/QuestRuntime';
import voiceIndex from '../public/assets/voice/quinn.json';
import { ATRIUM_ALSO, genesisManifest } from '../src/quests/000-genesis/manifest';
import { invisibleCityManifest } from '../src/quests/001-invisible-city/manifest';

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

  it('has a recorded take for every line and hint Quinn can say, in the sprite of the quest that says it', () => {
    const index: { sprites: { id: string; file: string; lines: { text: string; start: number; duration: number }[] }[] } = voiceIndex;
    // The home quest comes first: its sprite is the one that is always held.
    expect(index.sprites.map((s) => s.id)).toEqual([genesisManifest.id, invisibleCityManifest.id]);
    const everything = new Set(index.sprites.flatMap((s) => s.lines.map((l) => l.text)));
    const allSpoken: string[] = [];
    for (const [i, manifest] of [genesisManifest, invisibleCityManifest].entries()) {
      const spoken = [...Object.values(manifest.lines).flat(), ...Object.values(manifest.states).flatMap((s) => s.hints.map((h) => h.text))];
      allSpoken.push(...spoken);
      const own = new Set(index.sprites[i].lines.map((l) => l.text));
      // A line is recorded once. One a later quest shares with the home quest lives with the home quest.
      const home = new Set(index.sprites[0].lines.map((l) => l.text));
      // The Atrium's lines are captions only until the owner approves recording them: generated
      // voice is a paid asset. They are named here so that no other line can go unrecorded unnoticed.
      const awaiting = Object.entries(manifest.lines)
        .filter(([key]) => key === 'load-atrium' || key.startsWith('atrium-') || key.startsWith('run-'))
        .flatMap(([, lines]) => lines);
      if (manifest === genesisManifest) awaiting.push(ATRIUM_ALSO);
      expect(spoken.filter((text) => !own.has(text) && !home.has(text)).sort(), manifest.id).toEqual([...awaiting].sort());
    }
    // Nothing left over from lines that have since been rewritten.
    expect([...everything].filter((text) => !allSpoken.includes(text))).toEqual([]);
    for (const sprite of index.sprites) {
      let end = 0;
      for (const clip of sprite.lines) {
        expect(clip.start, clip.text).toBeGreaterThanOrEqual(end);
        expect(clip.duration, clip.text).toBeGreaterThan(0.2);
        end = clip.start + clip.duration;
      }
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
