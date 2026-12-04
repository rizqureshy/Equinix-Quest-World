import { describe, expect, it } from 'vitest';
import { CompanionGateway, type CompanionEffects } from '../src/companion/CompanionGateway';
import { EventBus, type WorldEvents } from '../src/core/EventBus';
import { QuestRuntime } from '../src/core/QuestRuntime';
import { genesisManifest } from '../src/quests/000-genesis/manifest';

const make = () => {
  const calls: string[] = [];
  const effects: CompanionEffects = {
    highlight: (id) => calls.push(`highlight:${id}`),
    showPath: (id) => calls.push(`path:${id}`),
    lead: (id) => calls.push(`lead:${id}`),
    replay: (id) => {
      calls.push(`replay:${id}`);
      return quest.state === 'awake';
    },
    setDismissed: (d) => calls.push(`dismissed:${d}`),
    focusedEntity: () => 'keystone',
  };
  const quest = new QuestRuntime(genesisManifest, new EventBus<WorldEvents>());
  const gateway = new CompanionGateway(quest, effects, ['awakening']);
  return { quest, gateway, calls };
};

/** Through the Threshold and the loading of the city, to the plaza. */
const ARRIVE = ['enter-city', 'loaded'];
const arrive = (quest: QuestRuntime) => ARRIVE.forEach((e) => quest.dispatch(e));

describe('CompanionGateway', () => {
  it('exposes only minimal, synthetic context', () => {
    const { quest, gateway } = make();
    arrive(quest);
    const ctx = gateway.getPlayerContext();
    expect(Object.keys(ctx).sort()).toEqual(
      ['availableDestinations', 'focusedObject', 'hintsDelivered', 'objective', 'questId', 'questTitle', 'role', 'state', 'zone'].sort(),
    );
    expect(ctx.state).toBe('exploring');
    expect(ctx.focusedObject).toBe('keystone');
    expect(ctx.availableDestinations.map((d) => d.id)).toEqual(['keystone', 'gateway']);
  });

  it('refuses identifiers that are not in the manifest', () => {
    const { quest, gateway, calls } = make();
    arrive(quest);
    expect(gateway.highlightObject('ring-of-power')).toEqual({ ok: false, reason: 'unknown_object' });
    expect(gateway.showPath('__proto__')).toEqual({ ok: false, reason: 'unknown_object' });
    expect(gateway.leadToward('constructor')).toEqual({ ok: false, reason: 'unknown_object' });
    expect(gateway.highlightObject(42 as unknown as string)).toEqual({ ok: false, reason: 'unknown_object' });
    expect(calls).toEqual([]);
  });

  it('refuses real objects that the current state does not expose', () => {
    const { gateway, calls } = make();
    // In the Threshold the city does not exist yet: only the miniature can be pointed at.
    expect(gateway.highlightObject('keystone')).toEqual({ ok: false, reason: 'not_available_in_current_state' });
    expect(gateway.showPath('anchor')).toEqual({ ok: false, reason: 'not_available_in_current_state' });
    expect(calls).toEqual([]);
    expect(gateway.highlightObject('model').ok).toBe(true);
    expect(calls).toEqual(['highlight:model']);
  });

  it('offers the Threshold its own gentle hints', () => {
    const { gateway, calls } = make();
    const first = gateway.offerHint();
    expect(first.ok && first.data.level).toBe(1);
    expect(calls).toEqual([]);
    const second = gateway.offerHint();
    expect(second.ok && second.data.level).toBe(2);
    expect(calls).toEqual(['highlight:model']);
  });

  it('performs allowed effects and reports success', () => {
    const { quest, gateway, calls } = make();
    arrive(quest);
    expect(gateway.highlightObject('keystone').ok).toBe(true);
    expect(gateway.showPath('keystone').ok).toBe(true);
    expect(gateway.leadToward('gateway').ok).toBe(true);
    expect(calls).toEqual(['highlight:keystone', 'path:keystone', 'lead:gateway']);
  });

  it('delivers hints from the ladder with their bounded effects', () => {
    const { quest, gateway, calls } = make();
    arrive(quest);
    const first = gateway.offerHint(3);
    expect(first.ok && first.data.level).toBe(1);
    const second = gateway.offerHint();
    expect(second.ok && second.data.level).toBe(2);
    const third = gateway.offerHint();
    expect(third.ok && third.data.level).toBe(3);
    expect(calls).toEqual(['lead:keystone', 'highlight:keystone', 'path:keystone']);
  });

  it('rejects malformed hint levels and states without hints', () => {
    const { quest, gateway } = make();
    quest.dispatch('enter-city');
    expect(gateway.offerHint()).toEqual({ ok: false, reason: 'no_hints_in_this_state' });
    quest.dispatch('loaded');
    expect(gateway.offerHint(0)).toEqual({ ok: false, reason: 'invalid_level' });
    expect(gateway.offerHint(1.5)).toEqual({ ok: false, reason: 'invalid_level' });
  });

  it('never changes quest progress', () => {
    const { quest, gateway } = make();
    arrive(quest);
    gateway.offerHint();
    gateway.offerHint();
    gateway.offerHint();
    gateway.highlightObject('keystone');
    gateway.showPath('keystone');
    gateway.dismissCompanion();
    expect(quest.state).toBe('exploring');
    expect(gateway.getQuestStatus()).toEqual({
      questId: 'quest-000-first-light',
      state: 'exploring',
      complete: false,
      completedThisVisit: false,
    });
  });

  it('only replays approved moments, and only once they have happened', () => {
    const { quest, gateway } = make();
    expect(gateway.replayMoment('credits')).toEqual({ ok: false, reason: 'unknown_moment' });
    expect(gateway.replayMoment('awakening')).toEqual({ ok: false, reason: 'moment_not_available_yet' });
    for (const e of [...ARRIVE, 'take-thread', 'connect-thread', 'awakened']) quest.dispatch(e);
    expect(gateway.replayMoment('awakening').ok).toBe(true);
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
