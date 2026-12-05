import { describe, expect, it } from 'vitest';
import { CompanionGateway, type CompanionEffects } from '../src/companion/CompanionGateway';
import { EventBus, type WorldEvents } from '../src/core/EventBus';
import { QuestRuntime } from '../src/core/QuestRuntime';
import { Story } from '../src/core/Story';
import { VISIT_MAX_AGE_MS, VisitStore } from '../src/core/VisitStore';
import { parseRequest } from '../src/operator/intents';
import { Operator } from '../src/operator/Operator';
import { genesisManifest } from '../src/quests/000-genesis/manifest';
import { invisibleCityManifest } from '../src/quests/001-invisible-city/manifest';
import { CAPACITY, InvisibleCityModel } from '../src/quests/001-invisible-city/scenario';
import { placeTags } from '../src/ui/Overlay';

/** Requests as understood while standing in the Invisible City. */
const inside = (text: string) => parseRequest(text, undefined, undefined, 'invisible-city');

describe('requests made inside a quest', () => {
  it('take "the city" to mean the one the player is standing in', () => {
    for (const text of ['show me the whole city', 'light up the city', 'what is this simulation', 'tell me about the city', 'is this exercise hard']) {
      const intent = inside(text);
      expect(intent, text).not.toEqual({ type: 'load', program: 'city' });
      expect(intent.type, text).not.toBe('unload');
    }
    // From the empty Canvas the same words still ask for the miniature city.
    expect(parseRequest('show me the city')).toEqual({ type: 'load', program: 'city' });
  });

  it('can still ask for the other city by a name of its own', () => {
    for (const text of ['load the small city', 'the miniature city please', 'take me to the interconnection one', 'the city of threads']) {
      expect(inside(text), text).toEqual({ type: 'load', program: 'city' });
    }
  });

  it('do not clear the world because an everyday word appeared in a sentence', () => {
    for (const text of [
      'close the card',
      'what happens at the end of the route between them',
      'why do payments leave our network at all',
      'can you remove the second line from the list',
      'is the building next door empty or is someone in there',
    ]) {
      expect(inside(text).type, text).not.toBe('unload');
    }
  });

  it('still clear the world when that is plainly what was asked', () => {
    for (const text of ['Clear it away', 'clear', 'leave', 'end this', 'close it', 'take me back', 'back to white', 'unload', 'get rid of all of this', 'exit']) {
      expect(inside(text), text).toEqual({ type: 'unload' });
      expect(parseRequest(text), text).toEqual({ type: 'unload' });
    }
  });
});

const world = () => {
  const calls: string[] = [];
  const state = { loaded: 'invisible-city' as string | null, atStake: true, asked: [] as string[], proceed: null as (() => void) | null };
  const effects: CompanionEffects = {
    highlight: () => {},
    showPath: () => {},
    lead: () => {},
    replay: () => false,
    setDismissed: () => {},
    focusedEntity: () => null,
    programs: () => [
      { id: 'city', title: 'The city', description: '' },
      { id: 'invisible-city', title: 'The Invisible City', description: '' },
    ],
    loadedProgram: () => state.loaded,
    programBusy: () => false,
    loadProgram: (id) => {
      calls.push(`load:${id}`);
      state.loaded = id;
    },
    unloadProgram: () => {
      calls.push('unload');
      state.loaded = null;
    },
    resetProgram: () => {
      calls.push('reset');
      return true;
    },
    confirmLoss: (change, proceed) => {
      if (!state.atStake) return false;
      state.asked.push(change);
      state.proceed = proceed;
      return true;
    },
    quest: { inspect: () => false, setLens: () => false, replayRoute: () => false, previewConnection: () => false, awaitingReflection: () => false, reflect: () => false, stepBack: () => false },
  };
  const bus = new EventBus<WorldEvents>();
  const said: string[] = [];
  bus.on('companion:cue', (c) => said.push(c.key));
  const gateway = new CompanionGateway(new QuestRuntime(genesisManifest, bus), effects);
  const operator = new Operator(bus, gateway);
  return { calls, state, gateway, operator, said };
};

describe('leaving a quest part-way through', () => {
  it('is asked about first, and nothing happens until the player answers', () => {
    const { calls, state, gateway } = world();
    expect(gateway.unloadProgram()).toEqual({ ok: false, reason: 'awaiting_confirmation' });
    expect(gateway.loadProgram('city')).toEqual({ ok: false, reason: 'awaiting_confirmation' });
    expect(gateway.resetProgram()).toEqual({ ok: false, reason: 'awaiting_confirmation' });
    expect(state.asked).toEqual(['unload', 'replace', 'reset']);
    expect(calls).toEqual([]);
    expect(state.loaded).toBe('invisible-city');
  });

  it('happens when the player agrees, and Quinn speaks only then', () => {
    const { calls, state, operator, said } = world();
    operator.handle('clear it away');
    expect(calls).toEqual([]);
    expect(said).toEqual([]);
    state.proceed?.();
    expect(calls).toEqual(['unload']);
    expect(said).toEqual(['clearing']);
  });

  it('does nothing if the player never agrees', () => {
    const { calls, state, operator, said } = world();
    operator.handle('load the small city');
    operator.handle('start it again');
    expect(state.asked).toEqual(['replace', 'reset']);
    expect(calls).toEqual([]);
    expect(said).toEqual([]);
  });

  it('is not asked about when nothing would be lost', () => {
    const { calls, state, gateway } = world();
    state.atStake = false;
    expect(gateway.unloadProgram().ok).toBe(true);
    expect(state.asked).toEqual([]);
    expect(calls).toEqual(['unload']);
    // Loading into an empty Canvas replaces nothing, so there is nothing to ask.
    state.atStake = true;
    expect(gateway.loadProgram('city').ok).toBe(true);
    expect(state.asked).toEqual([]);
  });

  it('does not act on an agreement that has gone stale', () => {
    const { calls, state, gateway } = world();
    gateway.unloadProgram();
    state.loaded = null;
    state.proceed?.();
    expect(calls).toEqual([]);
  });
});

const memory = () => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
};

describe('VisitStore', () => {
  const visit = { quest: 'q', chapter: { index: 4, total: 7 }, data: { state: 'lens' } };

  it('gives back what was kept', () => {
    const store = new VisitStore(memory());
    store.save(visit);
    expect(store.load()).toEqual(visit);
  });

  it('forgets on request, and forgets by itself after half a day', () => {
    let now = 1_000_000;
    const kept = memory();
    const store = new VisitStore(kept, () => now);
    store.save(visit);
    now += VISIT_MAX_AGE_MS + 1;
    expect(store.load()).toBeNull();
    now = 1_000_000;
    expect(store.load()).not.toBeNull();
    store.clear();
    expect(store.load()).toBeNull();
    expect(kept.data.size).toBe(0);
  });

  it('treats anything unreadable as nothing kept', () => {
    for (const raw of ['', 'not json', '[]', '{"at":"soon","visit":{}}', '{"at":1,"visit":{"quest":5,"data":{}}}', '{"at":1,"visit":{"quest":"q","data":null}}']) {
      const kept = memory();
      kept.data.set('questworld.visit.v1', raw);
      expect(new VisitStore(kept, () => 2).load(), raw).toBeNull();
    }
    expect(new VisitStore(null).load()).toBeNull();
  });

  it('works without anywhere to keep things', () => {
    const store = new VisitStore(null);
    store.save(visit);
    store.clear();
    const refusing = { getItem: () => null, setItem: () => { throw new Error('full'); } };
    expect(() => new VisitStore(refusing).save(visit)).not.toThrow();
  });
});

describe('putting a visit back', () => {
  it('restores what was looked at and connected, through the same rules', () => {
    const before = new InvisibleCityModel();
    before.inspect('meridian');
    before.setLens(true);
    before.inspect('payments');
    expect(before.connect('payments')).toBeNull();
    before.setLens(false);
    const after = new InvisibleCityModel();
    expect(after.restore(JSON.parse(JSON.stringify(before.save())))).toBe(true);
    expect(after.save()).toEqual(before.save());
    expect(after.activeLinks).toEqual(['payments']);
    expect(after.pristine).toBe(false);
  });

  it('drops anything the rules would not allow', () => {
    const model = new InvisibleCityModel();
    expect(model.restore({ lens: true, links: ['recovery', 'payments', 'cloud', 'ai', 'dragon'], inspected: ['meridian', 'nowhere'], sent: -4, role: 'emperor' })).toBe(true);
    expect(model.activeLinks.length).toBeLessThanOrEqual(CAPACITY);
    expect(model.activeLinks).not.toContain('recovery');
    expect(model.inspectedIds).toEqual(['meridian']);
    expect(model.paymentsSent).toBe(0);
    expect(model.role).toBe('cto');
    expect(model.restore('nonsense')).toBe(false);
    expect(model.restore(null)).toBe(false);
  });

  it('returns the quest to a state of its own, and to no other', () => {
    const bus = new EventBus<WorldEvents>();
    const quest = new QuestRuntime(genesisManifest, bus);
    quest.enter(invisibleCityManifest);
    for (const bad of ['constructor', 'awake', '', 7, null, undefined]) expect(quest.restore(bad), String(bad)).toBe(false);
    expect(quest.state).toBe(invisibleCityManifest.initialState);
    expect(quest.restore('lens')).toBe(true);
    expect(quest.state).toBe('lens');
  });

  it('tells the player which chapter they have come back to', () => {
    const bus = new EventBus<WorldEvents>();
    const quest = new QuestRuntime(genesisManifest, bus);
    const story = new Story(quest, bus);
    const beats: WorldEvents['story:beat'][] = [];
    bus.on('story:beat', (b) => beats.push(b));
    story.begin(0, false);
    expect(beats).toEqual([]);
    quest.enter(invisibleCityManifest);
    quest.restore('lens');
    expect(story.chapter).toMatchObject({ index: 4, total: 7, title: 'The Lens' });
    expect(beats.at(-1)).toMatchObject({ kind: 'chapter', title: 'The Lens', fresh: true });
  });

  it('counts a state between chapters as part of the chapter before it', () => {
    const bus = new EventBus<WorldEvents>();
    const quest = new QuestRuntime(genesisManifest, bus);
    const story = new Story(quest, bus);
    story.begin(0, false);
    quest.enter(invisibleCityManifest);
    quest.restore('hint');
    expect(story.chapter?.title).toBe('Something is hidden');
  });
});

describe('placeTags', () => {
  const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a): boolean =>
    Math.abs(a.x - b.x) < (a.w + b.w) / 2 && a.y > b.y - b.h && a.y - a.h < b.y;

  it('leaves tags alone when none covers another', () => {
    const tags = [
      { x: 100, y: 100, w: 80, h: 30, depth: 5 },
      { x: 300, y: 100, w: 80, h: 30, depth: 6 },
    ];
    expect(placeTags(tags, 800)).toEqual(tags);
  });

  it('lifts a tag clear of a nearer one it would cover', () => {
    const placed = placeTags(
      [
        { x: 200, y: 200, w: 120, h: 30, depth: 9, id: 'far' },
        { x: 230, y: 205, w: 120, h: 30, depth: 4, id: 'near' },
        { x: 210, y: 190, w: 120, h: 30, depth: 12, id: 'farther' },
      ],
      800,
    );
    expect(placed.find((t) => t.id === 'near')).toMatchObject({ x: 230, y: 205 });
    for (const a of placed) for (const b of placed) if (a !== b) expect(overlap(a, b), `${a.id}/${b.id}`).toBe(false);
  });

  it('keeps every tag inside the view', () => {
    const placed = placeTags(
      [
        { x: -10, y: 100, w: 100, h: 30, depth: 1 },
        { x: 795, y: 300, w: 100, h: 30, depth: 2 },
      ],
      800,
    );
    for (const t of placed) {
      expect(t.x - t.w / 2).toBeGreaterThanOrEqual(8);
      expect(t.x + t.w / 2).toBeLessThanOrEqual(792);
    }
  });
});
