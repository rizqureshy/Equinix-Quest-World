import { describe, expect, it } from 'vitest';
import { CompanionGateway, type CompanionEffects } from '../src/companion/CompanionGateway';
import { EventBus, type WorldEvents } from '../src/core/EventBus';
import { QuestRuntime } from '../src/core/QuestRuntime';
import { genesisManifest } from '../src/quests/000-genesis/manifest';

const PROGRAMS = [
  { id: 'colonnade', title: 'The Colonnade', description: 'White frames.' },
  { id: 'city', title: 'The interconnection simulation', description: 'A miniature city.' },
];

const make = () => {
  const calls: string[] = [];
  const world = { loaded: null as string | null, busy: false, resettable: false };
  const effects: CompanionEffects = {
    highlight: (id) => calls.push(`highlight:${id}`),
    showPath: (id) => calls.push(`path:${id}`),
    lead: (id) => calls.push(`lead:${id}`),
    replay: (id) => {
      calls.push(`replay:${id}`);
      return false;
    },
    setDismissed: (d) => calls.push(`dismissed:${d}`),
    focusedEntity: () => 'exchange',
    programs: () => PROGRAMS,
    loadedProgram: () => world.loaded,
    programBusy: () => world.busy,
    loadProgram: (id) => {
      calls.push(`load:${id}`);
      world.loaded = id;
    },
    unloadProgram: () => {
      calls.push('unload');
      world.loaded = null;
    },
    resetProgram: () => {
      calls.push('reset');
      return world.resettable;
    },
    quest: {
      inspect: () => false,
      setLens: () => false,
      replayRoute: () => false,
      previewConnection: () => false,
      awaitingReflection: () => false,
      reflect: () => false,
      stepBack: () => false,
    },
  };
  const quest = new QuestRuntime(genesisManifest, new EventBus<WorldEvents>());
  const gateway = new CompanionGateway(quest, effects, ['a-moment']);
  return { quest, gateway, calls, world };
};

describe('CompanionGateway', () => {
  it('exposes only minimal, synthetic context', () => {
    const { quest, gateway, world } = make();
    quest.dispatch('simulation-loaded');
    world.loaded = 'city';
    const ctx = gateway.getPlayerContext();
    expect(Object.keys(ctx).sort()).toEqual(
      [
        'availableDestinations', 'availablePrograms', 'focusedObject', 'hintsDelivered', 'loadedProgram',
        'objective', 'questId', 'questTitle', 'role', 'state', 'zone',
      ].sort(),
    );
    expect(ctx.zone).toBe('The Canvas');
    expect(ctx.state).toBe('quiet');
    expect(ctx.focusedObject).toBe('exchange');
    expect(ctx.loadedProgram).toBe('city');
    expect(ctx.availablePrograms.map((p) => p.id)).toEqual(['colonnade', 'city']);
    expect(ctx.availableDestinations.map((d) => d.id)).toEqual(['exchange', 'harbour', 'works', 'archive', 'garden', 'next']);
  });

  it('refuses identifiers that are not in the manifest', () => {
    const { quest, gateway, calls } = make();
    quest.dispatch('simulation-loaded');
    expect(gateway.highlightObject('ring-of-power')).toEqual({ ok: false, reason: 'unknown_object' });
    expect(gateway.showPath('__proto__')).toEqual({ ok: false, reason: 'unknown_object' });
    expect(gateway.leadToward('constructor')).toEqual({ ok: false, reason: 'unknown_object' });
    expect(gateway.highlightObject(42 as unknown as string)).toEqual({ ok: false, reason: 'unknown_object' });
    expect(calls).toEqual([]);
  });

  it('refuses real objects that the current state does not expose', () => {
    const { gateway, calls } = make();
    // In the empty Canvas the city does not exist: nothing in it can be pointed at.
    expect(gateway.highlightObject('exchange')).toEqual({ ok: false, reason: 'not_available_in_current_state' });
    expect(gateway.showPath('harbour')).toEqual({ ok: false, reason: 'not_available_in_current_state' });
    expect(calls).toEqual([]);
  });

  it('performs allowed effects and reports success', () => {
    const { quest, gateway, calls } = make();
    quest.dispatch('simulation-loaded');
    expect(gateway.highlightObject('exchange').ok).toBe(true);
    expect(gateway.showPath('works').ok).toBe(true);
    expect(gateway.leadToward('next').ok).toBe(true);
    expect(calls).toEqual(['highlight:exchange', 'path:works', 'lead:next']);
  });

  it('delivers hints from the ladder with their bounded effects', () => {
    const { quest, gateway, calls } = make();
    quest.dispatch('simulation-loaded');
    const first = gateway.offerHint(3);
    expect(first.ok && first.data.level).toBe(1);
    const second = gateway.offerHint();
    expect(second.ok && second.data.level).toBe(2);
    const third = gateway.offerHint();
    expect(third.ok && third.data.level).toBe(3);
    expect(calls).toEqual(['lead:next', 'highlight:next', 'path:exchange']);
  });

  it('offers the empty Canvas its own gentle hints, which point at nothing', () => {
    const { gateway, calls } = make();
    const first = gateway.offerHint();
    expect(first.ok && first.data.level).toBe(1);
    const second = gateway.offerHint();
    expect(second.ok && second.data.text).toMatch(/Invisible City/);
    expect(calls).toEqual([]);
  });

  it('rejects malformed hint levels', () => {
    const { gateway } = make();
    expect(gateway.offerHint(0)).toEqual({ ok: false, reason: 'invalid_level' });
    expect(gateway.offerHint(1.5)).toEqual({ ok: false, reason: 'invalid_level' });
  });

  it('never changes quest progress', () => {
    const { quest, gateway } = make();
    quest.dispatch('simulation-loaded');
    gateway.offerHint();
    gateway.offerHint();
    gateway.offerHint();
    gateway.highlightObject('exchange');
    gateway.showPath('exchange');
    gateway.dismissCompanion();
    gateway.loadProgram('colonnade');
    gateway.unloadProgram();
    gateway.resetProgram();
    expect(quest.state).toBe('quiet');
    expect(gateway.getQuestStatus()).toEqual({
      questId: 'quest-000-first-light',
      state: 'quiet',
      complete: false,
      completedThisVisit: false,
    });
  });

  it('only replays approved moments, and only once they have happened', () => {
    const { gateway } = make();
    expect(gateway.replayMoment('credits')).toEqual({ ok: false, reason: 'unknown_moment' });
    expect(gateway.replayMoment('a-moment')).toEqual({ ok: false, reason: 'moment_not_available_yet' });
  });

  it('can be dismissed and recalled', () => {
    const { gateway, calls } = make();
    expect(gateway.dismissCompanion().ok).toBe(true);
    expect(gateway.isDismissed).toBe(true);
    expect(gateway.recallCompanion().ok).toBe(true);
    expect(gateway.isDismissed).toBe(false);
    expect(calls).toEqual(['dismissed:true', 'dismissed:false']);
  });
});

describe('CompanionGateway as operator', () => {
  it('lists what can be loaded and what is present', () => {
    const { gateway, world } = make();
    world.loaded = 'city';
    expect(gateway.listPrograms().map((p) => [p.id, p.loaded])).toEqual([
      ['colonnade', false],
      ['city', true],
    ]);
  });

  it('loads only programs on the engine own list', () => {
    const { gateway, calls } = make();
    for (const bad of ['dragon', '', '__proto__', 'constructor', 7 as unknown as string, null as unknown as string]) {
      expect(gateway.loadProgram(bad)).toEqual({ ok: false, reason: 'unknown_program' });
    }
    expect(calls).toEqual([]);
    expect(gateway.loadProgram('city').ok).toBe(true);
    expect(calls).toEqual(['load:city']);
  });

  it('changes one thing at a time', () => {
    const { gateway, calls, world } = make();
    world.busy = true;
    expect(gateway.loadProgram('city')).toEqual({ ok: false, reason: 'busy' });
    expect(gateway.unloadProgram()).toEqual({ ok: false, reason: 'busy' });
    expect(gateway.resetProgram()).toEqual({ ok: false, reason: 'busy' });
    expect(calls).toEqual([]);
  });

  it('does not load what is already here, and swaps what is not', () => {
    const { gateway, calls, world } = make();
    world.loaded = 'city';
    expect(gateway.loadProgram('city')).toEqual({ ok: false, reason: 'already_loaded' });
    expect(gateway.loadProgram('colonnade').ok).toBe(true);
    expect(calls).toEqual(['load:colonnade']);
  });

  it('unloads and resets only when there is something there', () => {
    const { gateway, calls, world } = make();
    expect(gateway.unloadProgram()).toEqual({ ok: false, reason: 'nothing_loaded' });
    expect(gateway.resetProgram()).toEqual({ ok: false, reason: 'nothing_loaded' });
    world.loaded = 'city';
    expect(gateway.resetProgram()).toEqual({ ok: false, reason: 'nothing_to_reset' });
    world.resettable = true;
    expect(gateway.resetProgram().ok).toBe(true);
    expect(gateway.unloadProgram().ok).toBe(true);
    expect(calls).toEqual(['reset', 'reset', 'unload']);
    expect(world.loaded).toBeNull();
  });
});
