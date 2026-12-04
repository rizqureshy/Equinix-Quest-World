import { describe, expect, it } from 'vitest';
import { EventBus, type WorldEvents } from '../src/core/EventBus';
import { QuestRuntime, validateManifest, type QuestManifest } from '../src/core/QuestRuntime';
import { genesisManifest } from '../src/quests/000-genesis/manifest';

const make = () => {
  const bus = new EventBus<WorldEvents>();
  const events: string[] = [];
  bus.on('quest:state', (e) => events.push(`${e.from}>${e.to}`));
  bus.on('quest:complete', () => events.push('complete'));
  return { quest: new QuestRuntime(genesisManifest, bus), events };
};

describe('Genesis manifest', () => {
  it('is internally consistent', () => {
    expect(() => validateManifest(genesisManifest)).not.toThrow();
  });

  it('rejects a transition to an undefined state', () => {
    const broken: QuestManifest = {
      ...genesisManifest,
      states: { ...genesisManifest.states, arrival: { ...genesisManifest.states.arrival, on: { settled: 'nowhere' } } },
    };
    expect(() => validateManifest(broken)).toThrow(/undefined state "nowhere"/);
  });

  it('rejects a hint that points at something the state does not expose', () => {
    const broken: QuestManifest = {
      ...genesisManifest,
      states: {
        ...genesisManifest.states,
        arrival: { ...genesisManifest.states.arrival, hints: [{ text: 'x', action: { type: 'highlight', target: 'anchor' } }] },
      },
    };
    expect(() => validateManifest(broken)).toThrow(/not a destination/);
  });

  it('gives every state that can stall the player a hint ladder', () => {
    expect(genesisManifest.states.exploring.hints.length).toBe(3);
    expect(genesisManifest.states.carrying.hints.length).toBe(3);
  });
});

describe('QuestRuntime', () => {
  it('follows the intended path to completion', () => {
    const { quest, events } = make();
    expect(quest.state).toBe('arrival');
    for (const e of ['settled', 'take-thread', 'connect-thread', 'awakened']) expect(quest.dispatch(e)).toBe(true);
    expect(quest.state).toBe('awake');
    expect(quest.isComplete).toBe(true);
    expect(events).toEqual(['arrival>exploring', 'exploring>carrying', 'carrying>awakening', 'awakening>awake', 'complete']);
  });

  it('refuses events the current state does not allow', () => {
    const { quest, events } = make();
    expect(quest.dispatch('connect-thread')).toBe(false);
    expect(quest.dispatch('awakened')).toBe(false);
    expect(quest.state).toBe('arrival');
    expect(events).toEqual([]);
  });

  it('treats inherited object property names as unknown events', () => {
    const { quest } = make();
    for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(quest.can(name)).toBe(false);
      expect(quest.dispatch(name)).toBe(false);
    }
    expect(quest.state).toBe('arrival');
  });

  it('cannot skip from exploring straight to awake', () => {
    const { quest } = make();
    quest.dispatch('settled');
    expect(quest.dispatch('connect-thread')).toBe(false);
    expect(quest.dispatch('awakened')).toBe(false);
    expect(quest.state).toBe('exploring');
  });

  it('lets the player put the thread back and try again', () => {
    const { quest } = make();
    quest.dispatch('settled');
    quest.dispatch('take-thread');
    expect(quest.allows('drop-thread')).toBe(true);
    quest.dispatch('drop-thread');
    expect(quest.state).toBe('exploring');
    expect(quest.allows('take-thread')).toBe(true);
  });

  it('is reversible after completion and remembers that it was completed', () => {
    const { quest, events } = make();
    for (const e of ['settled', 'take-thread', 'connect-thread', 'awakened', 'release-thread', 'quieted']) quest.dispatch(e);
    expect(quest.state).toBe('exploring');
    expect(quest.isComplete).toBe(false);
    expect(quest.hasCompleted).toBe(true);
    // Completing a second time does not announce completion again.
    for (const e of ['take-thread', 'connect-thread', 'awakened']) quest.dispatch(e);
    expect(events.filter((e) => e === 'complete').length).toBe(1);
  });

  it('can replay the awakening without losing completion', () => {
    const { quest } = make();
    for (const e of ['settled', 'take-thread', 'connect-thread', 'awakened']) quest.dispatch(e);
    expect(quest.dispatch('replay')).toBe(true);
    expect(quest.state).toBe('awakening');
    expect(quest.hasCompleted).toBe(true);
  });

  it('hands out hints in order and never skips ahead', () => {
    const { quest } = make();
    quest.dispatch('settled');
    const hints = genesisManifest.states.exploring.hints;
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

  it('tracks hints per state and offers none where none are written', () => {
    const { quest } = make();
    expect(quest.takeHint()).toBeNull();
    quest.dispatch('settled');
    quest.takeHint();
    quest.dispatch('take-thread');
    expect(quest.hintsDelivered).toBe(0);
  });

  it('reset returns to a clean first visit', () => {
    const { quest } = make();
    for (const e of ['settled', 'take-thread', 'connect-thread', 'awakened']) quest.dispatch(e);
    quest.reset();
    expect(quest.state).toBe('arrival');
    expect(quest.hasCompleted).toBe(false);
  });
});
