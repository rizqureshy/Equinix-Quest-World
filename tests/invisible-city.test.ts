import { describe as suite, expect, it } from 'vitest';
import { CompanionGateway, type CompanionEffects, type QuestTools } from '../src/companion/CompanionGateway';
import { EventBus, type WorldEvents } from '../src/core/EventBus';
import { QuestRuntime, validateManifest } from '../src/core/QuestRuntime';
import { Operator } from '../src/operator/Operator';
import { genesisManifest } from '../src/quests/000-genesis/manifest';
import { invisibleCityManifest } from '../src/quests/001-invisible-city/manifest';
import {
  CAPACITY,
  DIRECT_ROUTE,
  DISCOVERY_PROMPTS,
  ENTITY_IDS,
  EXISTING_ROUTE,
  InvisibleCityModel,
  PARTICIPANTS,
  STORY_ELEMENTS,
  describe,
  storyElements,
} from '../src/quests/001-invisible-city/scenario';

const withLens = (): InvisibleCityModel => {
  const m = new InvisibleCityModel();
  m.setLens(true);
  return m;
};

suite('Quest 001 scenario: connections', () => {
  it('starts with two connections to make, nothing linked and the existing route', () => {
    const m = new InvisibleCityModel();
    expect(m.creditsRemaining).toBe(CAPACITY);
    expect(CAPACITY).toBe(2);
    expect(m.activeLinks).toEqual([]);
    expect(m.routeMode).toBe('existing');
    expect(m.route()).toEqual(EXISTING_ROUTE);
    expect(m.pristine).toBe(true);
  });

  it('shows possibilities only through the Lens', () => {
    const m = new InvisibleCityModel();
    for (const p of ['payments', 'cloud', 'ai']) expect(m.canConnect(p)).toBe('lens_off');
    expect(m.connect('payments')).toBe('lens_off');
    expect(m.activeLinks).toEqual([]);
    m.setLens(true);
    expect(m.canConnect('payments')).toBeNull();
  });

  it('allows the payment, cloud and AI links, and never the recovery one', () => {
    const m = withLens();
    expect(m.canConnect('payments')).toBeNull();
    expect(m.canConnect('cloud')).toBeNull();
    expect(m.canConnect('ai')).toBeNull();
    expect(m.canConnect('recovery')).toBe('needs_verification');
    expect(m.connect('recovery')).toBe('needs_verification');
    expect(m.creditsRemaining).toBe(2);
  });

  it('refuses things that are not connection choices, and names it does not know', () => {
    const m = withLens();
    for (const id of ['meridian', 'transit_a', 'transit_b']) expect(m.connect(id), id).toBe('not_a_choice');
    for (const id of ['constructor', 'toString', '__proto__', '', 'partner-x', 42, null, undefined, {}]) {
      expect(m.connect(id), String(id)).toBe('unknown_entity');
    }
    expect(m.activeLinks).toEqual([]);
    expect(m.creditsRemaining).toBe(2);
  });

  it('spends one unit of capacity per link and stops at two', () => {
    const m = withLens();
    expect(m.connect('payments')).toBeNull();
    expect(m.creditsRemaining).toBe(1);
    expect(m.connect('cloud')).toBeNull();
    expect(m.creditsRemaining).toBe(0);
    expect(m.connect('ai')).toBe('no_capacity');
    expect(m.activeLinks).toEqual(['payments', 'cloud']);
  });

  it('never charges twice for the same link', () => {
    const m = withLens();
    m.connect('cloud');
    expect(m.connect('cloud')).toBe('already_linked');
    expect(m.connect('cloud')).toBe('already_linked');
    expect(m.creditsRemaining).toBe(1);
    expect(m.activeLinks).toEqual(['cloud']);
  });

  it('returns the capacity when a link is removed, so configurations can be compared', () => {
    const m = withLens();
    m.connect('cloud');
    m.connect('ai');
    expect(m.remove('cloud')).toBe(true);
    expect(m.creditsRemaining).toBe(1);
    expect(m.connect('payments')).toBeNull();
    expect(m.activeLinks).toEqual(['payments', 'ai']);
    // Removing what is not there changes nothing.
    expect(m.remove('cloud')).toBe(false);
    expect(m.remove('recovery')).toBe(false);
    expect(m.remove('meridian')).toBe(false);
    expect(m.creditsRemaining).toBe(0);
  });

  it('keeps links that exist when the Lens is switched off', () => {
    const m = withLens();
    m.connect('payments');
    m.setLens(false);
    expect(m.activeLinks).toEqual(['payments']);
    expect(m.routeMode).toBe('alternative');
  });
});

suite('Quest 001 scenario: the payment route', () => {
  it('only the payment link changes how a payment travels', () => {
    for (const p of PARTICIPANTS) {
      const m = withLens();
      m.connect(p);
      expect(m.routeMode, p).toBe(p === 'payments' ? 'alternative' : 'existing');
    }
    const m = withLens();
    m.connect('cloud');
    m.connect('ai');
    expect(m.route()).toEqual(EXISTING_ROUTE);
    expect(m.send()).toEqual(EXISTING_ROUTE);
    expect(m.lastRoute).toBe('existing');
  });

  it('offers the direct route only while the payment link exists, and keeps the old one for comparison', () => {
    const m = withLens();
    expect(m.canSend('alternative')).toBe(false);
    expect(m.send('alternative')).toBeNull();
    expect(m.paymentsSent).toBe(0);
    m.connect('payments');
    expect(m.send()).toEqual(DIRECT_ROUTE);
    expect(m.send('existing')).toEqual(EXISTING_ROUTE);
    expect(m.paymentsSent).toBe(2);
    m.remove('payments');
    expect(m.send()).toEqual(EXISTING_ROUTE);
    expect(m.send('alternative')).toBeNull();
  });

  it('describes routes by the segments they cross, with no numbers attached', () => {
    expect(EXISTING_ROUTE).toEqual(['meridian', 'transit_a', 'transit_b', 'payments']);
    expect(DIRECT_ROUTE).toEqual(['meridian', 'payments']);
    const m = withLens();
    m.connect('payments');
    m.send();
    for (const id of ENTITY_IDS) {
      const text = [describe(id, m).title, ...describe(id, m).body].join(' ');
      expect(text, id).not.toMatch(/\d\s?(ms|milliseconds|%|percent|x faster)|\$|€|£/i);
    }
  });
});

suite('Quest 001 scenario: reset', () => {
  it('puts everything back: links, capacity, the Lens, what was looked at, the role', () => {
    const m = withLens();
    m.inspect('payments');
    m.connect('payments');
    m.connect('ai');
    m.send();
    m.role = 'seller';
    m.reset();
    expect(m.pristine).toBe(true);
    expect(m.activeLinks).toEqual([]);
    expect(m.creditsRemaining).toBe(2);
    expect(m.lensEnabled).toBe(false);
    expect(m.inspectedIds).toEqual([]);
    expect(m.hasInspected('payments', true)).toBe(false);
    expect(m.lastRoute).toBeNull();
    expect(m.role).toBe('cto');
    expect(m.routeMode).toBe('existing');
  });
});

suite('Quest 001 scenario: what the cards say', () => {
  it('does not say who is inside a building until something identifies it', () => {
    const m = new InvisibleCityModel();
    for (const id of ['payments', 'cloud', 'ai', 'recovery'] as const) {
      const card = describe(id, m);
      expect(card.tag, id).toBeNull();
      expect(card.title.toLowerCase(), id).not.toContain('provider');
      expect(card.title.toLowerCase(), id).not.toContain('processor');
    }
    expect(describe('meridian', m).title).toBe('Meridian Financial');
  });

  it('tells the three kinds of reach apart, in words, once the Lens is on', () => {
    const m = withLens();
    expect(describe('payments', m).tag).toBe('Same facility');
    expect(describe('cloud', m).tag).toBe('Reachable on the platform');
    expect(describe('ai', m).tag).toBe('Reachable on the platform');
    expect(describe('recovery', m).tag).toBe('Needs verification');
    expect(describe('recovery', m).body.join(' ')).toContain('cannot be connected in this scenario');
  });

  it('never implies that an unrelated link improves payments', () => {
    const m = withLens();
    m.connect('cloud');
    m.connect('ai');
    expect(describe('cloud', m).body.join(' ')).toContain('does not change how payments travel');
    expect(describe('ai', m).body.join(' ')).toContain('does not change how payments travel');
  });
});

suite('Quest 001: the seller reflection', () => {
  it('hears the five elements in a full customer value story', () => {
    const story =
      'Meridian needs predictable payments, and that depends on their processor. I would explore a private connection so that they have more control, after checking that the processor can actually be reached.';
    expect(storyElements(story)).toEqual([...STORY_ELEMENTS]);
  });

  it('hears what is missing from a partial one', () => {
    expect(storyElements('We should connect you to your processor.')).toEqual(['dependency', 'connection']);
    expect(storyElements('hello there')).toEqual([]);
  });

  it('offers openings to choose from, each of which is itself a question', () => {
    expect(DISCOVERY_PROMPTS.length).toBeGreaterThanOrEqual(3);
    for (const prompt of DISCOVERY_PROMPTS) expect(prompt).toContain('?');
  });
});

suite('Quest 001 manifest', () => {
  it('is well formed and carries the suggested identifier', () => {
    expect(() => validateManifest(invisibleCityManifest)).not.toThrow();
    expect(invisibleCityManifest.id).toBe('quest-001-invisible-city');
  });

  it('walks the eight scenes in order and can be put back to the start from any of them', () => {
    const bus = new EventBus<WorldEvents>();
    const runtime = new QuestRuntime(genesisManifest, bus);
    runtime.enter(invisibleCityManifest);
    const path = ['payment-sent', 'route-understood', 'lens-on', 'discovered', 'consequence-seen', 'seller-shift', 'reflected'];
    const seen = [runtime.state];
    for (const event of path) {
      expect(runtime.dispatch(event), event).toBe(true);
      seen.push(runtime.state);
    }
    expect(seen).toEqual(['loaded', 'follow_data', 'hint', 'lens', 'connect', 'awaken', 'seller', 'complete']);
    expect(runtime.isComplete).toBe(true);
    for (const id of Object.keys(invisibleCityManifest.states)) {
      expect(invisibleCityManifest.states[id].on['quest-reset'], id).toBe('loaded');
    }
  });

  it('cannot skip a scene', () => {
    const runtime = new QuestRuntime(genesisManifest, new EventBus<WorldEvents>());
    runtime.enter(invisibleCityManifest);
    for (const event of ['lens-on', 'discovered', 'consequence-seen', 'seller-shift', 'reflected']) {
      expect(runtime.dispatch(event), event).toBe(false);
    }
    expect(runtime.state).toBe('loaded');
  });

  it('allows connecting only from the scene where Quinn asks which connection matters', () => {
    const allows = (state: string, interaction: string): boolean => invisibleCityManifest.states[state].interactions.includes(interaction);
    for (const state of ['loaded', 'follow_data', 'hint', 'lens']) expect(allows(state, 'connect'), state).toBe(false);
    for (const state of ['connect', 'awaken', 'seller', 'complete']) expect(allows(state, 'connect'), state).toBe(true);
    for (const state of ['loaded', 'follow_data']) expect(allows(state, 'toggle-lens'), state).toBe(false);
    for (const state of Object.keys(invisibleCityManifest.states)) expect(allows(state, 'inspect'), state).toBe(true);
  });

  it('leaves the home quest in force again when the city is taken away', () => {
    const bus = new EventBus<WorldEvents>();
    const runtime = new QuestRuntime(genesisManifest, bus);
    expect(runtime.manifest.id).toBe('quest-000-first-light');
    runtime.enter(invisibleCityManifest);
    runtime.dispatch('payment-sent');
    expect(runtime.manifest.id).toBe('quest-001-invisible-city');
    // Quinn's operator lines stay available inside the quest; its own lines take precedence.
    expect(runtime.linesFor('clearing')).toEqual(genesisManifest.lines.clearing);
    expect(runtime.linesFor('threads-cleared')).toEqual(invisibleCityManifest.lines['threads-cleared']);
    expect(runtime.linesFor('constructor')).toBeUndefined();
    runtime.leave();
    expect(runtime.manifest.id).toBe('quest-000-first-light');
    expect(runtime.state).toBe('canvas');
    expect(runtime.linesFor('ready')).toBeUndefined();
    // Entering again starts from the beginning: nothing was kept.
    runtime.enter(invisibleCityManifest);
    expect(runtime.state).toBe('loaded');
    expect(runtime.hasCompleted).toBe(false);
  });

  it('has a line for every moment the quest cues', () => {
    const needed = [
      'ready', 'inspected-meridian', 'follow', 'segment', 'hidden', 'lens-on', 'lens-off', 'close', 'choose',
      'linked-payments', 'linked-cloud', 'linked-ai', 'unverified', 'no-capacity', 'removed', 'sent-direct', 'sent-same', 'sent-old',
      'awaken', 'offer-seller', 'seller', 'reflect-short', 'reflect-verify', 'reflect-need', 'reflect-dependency', 'reflect-connection',
      'reflect-outcome', 'reflect-all', 'ending', 'threads-cleared', 'op-not-now',
    ];
    for (const key of needed) expect(invisibleCityManifest.lines[key]?.length, key).toBeGreaterThan(0);
    expect(genesisManifest.lines['load-invisible-city']?.length).toBeGreaterThan(0);
  });

  it('keeps Quinn brief and never has Quinn promise an outcome', () => {
    const all = [...Object.values(invisibleCityManifest.lines).flat(), ...Object.values(invisibleCityManifest.states).flatMap((s) => s.hints.map((h) => h.text))];
    for (const line of all) {
      expect(line.length, line).toBeLessThanOrEqual(120);
      expect(line, line).not.toMatch(/guarantee|always faster|will be faster|cheaper|\d+\s?(ms|%)/i);
    }
  });
});

suite('Quest 001 through the gateway and the operator', () => {
  const make = () => {
    const bus = new EventBus<WorldEvents>();
    const calls: string[] = [];
    const said: string[] = [];
    const tools = { available: true, awaiting: false };
    bus.on('companion:cue', (cue) => said.push(cue.key));
    const quest: QuestTools = {
      inspect: (id) => (calls.push(`inspect:${id}`), tools.available),
      setLens: (on) => (calls.push(`lens:${on}`), tools.available),
      replayRoute: (mode) => (calls.push(`replay:${mode}`), tools.available),
      previewConnection: (id) => (calls.push(`preview:${id}`), tools.available),
      awaitingReflection: () => tools.awaiting,
      reflect: (text) => (calls.push(`reflect:${text.length}`), true),
      stepBack: () => (calls.push('step-back'), tools.available),
    };
    const effects: CompanionEffects = {
      highlight: () => {},
      showPath: () => {},
      lead: () => {},
      replay: () => false,
      setDismissed: () => {},
      focusedEntity: () => null,
      programs: () => [{ id: 'invisible-city', title: 'The Invisible City', description: '' }],
      loadedProgram: () => 'invisible-city',
      programBusy: () => false,
      loadProgram: () => {},
      unloadProgram: () => {},
      resetProgram: () => true,
      quest,
    };
    const runtime = new QuestRuntime(genesisManifest, bus);
    runtime.enter(invisibleCityManifest);
    const gateway = new CompanionGateway(runtime, effects);
    const operator = new Operator(bus, gateway);
    const ask = (text: string): void => bus.emit('request', { text, via: 'typed' });
    return { gateway, operator, ask, calls, said, tools };
  };

  it('has no way for a companion to make or remove a connection', () => {
    const { gateway } = make();
    const names = Object.getOwnPropertyNames(Object.getPrototypeOf(gateway));
    expect(names.filter((n) => /confirm|connect(?!ion)|removeLink|activate/i.test(n))).toEqual([]);
    expect(names).toContain('previewConnection');
  });

  it('rejects entities the quest does not have', () => {
    const { gateway, calls } = make();
    for (const id of ['partner-x', 'constructor', '', 'exchange']) {
      expect(gateway.inspectEntity(id).ok, id).toBe(false);
      expect(gateway.previewConnection(id).ok, id).toBe(false);
    }
    expect(calls).toEqual([]);
    expect(gateway.inspectEntity('payments').ok).toBe(true);
    expect(gateway.toggleLens('yes' as unknown as boolean).ok).toBe(false);
    expect(gateway.replayRoute('fastest' as unknown as 'current').ok).toBe(false);
  });

  it('turns requests into previews and views, never into decisions', () => {
    const { ask, calls, said } = make();
    ask('Turn on the Lens');
    ask('send a payment');
    ask('connect to the payment processor');
    ask('look at the cloud');
    ask('show me the bigger picture');
    expect(calls).toEqual(['lens:true', 'replay:current', 'preview:payments', 'inspect:cloud', 'step-back']);
    expect(said).toEqual([]);
  });

  it('says so, plainly, when the quest refuses', () => {
    const { ask, said, tools } = make();
    tools.available = false;
    ask('Turn on the Lens');
    expect(said).toEqual(['op-not-now']);
  });

  it('treats a full sentence as the answer when the quest has asked a question', () => {
    const { ask, calls, tools, operator } = make();
    tools.awaiting = true;
    ask('I would ask which partners matter most to payments and whether we could connect them');
    expect(calls).toEqual(['reflect:84']);
    // The words themselves are not kept anywhere the operator can show them.
    expect(operator.last?.text).not.toContain('partners');
    // Short phrases are still requests.
    ask('Turn off the Lens');
    expect(calls[1]).toBe('lens:false');
  });

  it('does not send the player\'s words to a quest that has not asked for them', () => {
    const { gateway, calls } = make();
    expect(gateway.submitReflection('anything at all').ok).toBe(false);
    expect(calls).toEqual([]);
  });
});
