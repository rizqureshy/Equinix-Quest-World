import { describe, expect, it } from 'vitest';
import { CompanionGateway, type CompanionEffects } from '../src/companion/CompanionGateway';
import { EventBus, type WorldEvents } from '../src/core/EventBus';
import { QuestRuntime } from '../src/core/QuestRuntime';
import { parseRequest } from '../src/operator/intents';
import { Operator } from '../src/operator/Operator';
import { genesisManifest } from '../src/quests/000-genesis/manifest';

describe('parseRequest', () => {
  const load = (program: string) => ({ type: 'load', program });

  it('understands the many ways of asking for the simulation', () => {
    for (const text of [
      'Load the interconnection simulation',
      'load an interconnection simulation.',
      'Quinn, can you show me the city?',
      'I want to try the exercise',
      'SIMULATION',
      'bring up a town',
    ]) {
      expect(parseRequest(text), text).toEqual(load('city'));
    }
  });

  it('understands requests for the first Quest', () => {
    for (const text of ['Load the Invisible City', 'the invisible city please', 'show me what you found', 'that business you mentioned', 'Load The Invisible City']) {
      expect(parseRequest(text), text).toEqual(load('invisible-city'));
    }
  });

  it('understands what can be asked for inside a quest', () => {
    expect(parseRequest('Turn on the Lens')).toEqual({ type: 'lens', on: true });
    expect(parseRequest('activate the equinix lens')).toEqual({ type: 'lens', on: true });
    expect(parseRequest('lens off please')).toEqual({ type: 'lens', on: false });
    expect(parseRequest('Turn off the Lens')).toEqual({ type: 'lens', on: false });
    expect(parseRequest('Send a payment')).toEqual({ type: 'send', mode: 'current' });
    expect(parseRequest('replay the transaction')).toEqual({ type: 'send', mode: 'current' });
    expect(parseRequest('send the payment the old way')).toEqual({ type: 'send', mode: 'existing' });
    expect(parseRequest('Show me the bigger picture')).toEqual({ type: 'seller' });
    expect(parseRequest('look at the payment processor')).toEqual({ type: 'inspect', entity: 'payments' });
    expect(parseRequest('what is the AI provider?')).toEqual({ type: 'inspect', entity: 'ai' });
    expect(parseRequest('tell me about the second network')).toEqual({ type: 'inspect', entity: 'transit_b' });
    expect(parseRequest('connect to the cloud')).toEqual({ type: 'connect', entity: 'cloud' });
    expect(parseRequest('remove the cloud link')).toEqual({ type: 'connect', entity: 'cloud' });
    expect(parseRequest('Start it again')).toEqual({ type: 'reset' });
  });

  it('still sends things away when asked to, whatever else is loaded', () => {
    expect(parseRequest('send it away')).toEqual({ type: 'unload' });
    expect(parseRequest('Clear it away')).toEqual({ type: 'unload' });
  });

  it('understands requests for the colonnade', () => {
    for (const text of ['Show me the colonnade', 'the frames again', 'give me somewhere to stand', 'load some arches']) {
      expect(parseRequest(text), text).toEqual(load('colonnade'));
    }
  });

  it('tells clearing the world from clearing the threads', () => {
    for (const text of ['Clear it away', 'unload', 'take me back to the white world', 'remove the city', 'back to white', 'close the simulation']) {
      expect(parseRequest(text), text).toEqual({ type: 'unload' });
    }
    for (const text of ['Clear the threads', 'remove all the connections', 'start over', 'reset', 'cut the links']) {
      expect(parseRequest(text), text).toEqual({ type: 'reset' });
    }
  });

  it('understands asking what there is, and asking for help', () => {
    for (const text of ['What can you load?', 'what else is there', 'show me what you have']) {
      expect(parseRequest(text), text).toEqual({ type: 'list' });
    }
    for (const text of ['help', 'I am stuck', 'what do I do now?', 'give me a hint']) {
      expect(parseRequest(text), text).toEqual({ type: 'hint' });
    }
  });

  it('understands being told to be quiet and to come back', () => {
    expect(parseRequest('please be quiet')).toEqual({ type: 'quiet' });
    expect(parseRequest('Quinn, come back')).toEqual({ type: 'recall' });
  });

  it('is honest about what it does not understand', () => {
    for (const text of ['', '   ', '?!', 'load a dragon', 'make me a sandwich', 'constructor', '__proto__']) {
      expect(parseRequest(text), text).toEqual({ type: 'unknown' });
    }
  });

  it('does not match words inside other words', () => {
    // "scarcity" contains "city"; "enclosed" contains "close".
    expect(parseRequest('scarcity')).toEqual({ type: 'unknown' });
    expect(parseRequest('enclosed')).toEqual({ type: 'unknown' });
  });
});

describe('Operator', () => {
  const make = () => {
    const bus = new EventBus<WorldEvents>();
    const world = { loaded: null as string | null, busy: false, threads: 0 };
    const said: string[] = [];
    let calls = 0;
    bus.on('companion:cue', (cue) => said.push(cue.key));
    bus.on('companion:call', () => calls++);
    const effects: CompanionEffects = {
      highlight: () => {},
      showPath: () => {},
      lead: () => {},
      replay: () => false,
      setDismissed: () => {},
      focusedEntity: () => null,
      programs: () => [
        { id: 'colonnade', title: 'The Colonnade', description: '' },
        { id: 'city', title: 'The interconnection simulation', description: '' },
      ],
      loadedProgram: () => world.loaded,
      programBusy: () => world.busy,
      loadProgram: (id) => (world.loaded = id),
      unloadProgram: () => (world.loaded = null),
      resetProgram: () => {
        const had = world.threads > 0;
        world.threads = 0;
        return had;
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
    const gateway = new CompanionGateway(new QuestRuntime(genesisManifest, bus), effects);
    const operator = new Operator(bus, gateway);
    const ask = (text: string): void => bus.emit('request', { text, via: 'typed' });
    return { ask, world, said, gateway, operator, calls: () => calls };
  };

  it('loads what was asked for and says so', () => {
    const { ask, world, said, operator } = make();
    ask('Load the interconnection simulation');
    expect(world.loaded).toBe('city');
    expect(said).toEqual(['load-city']);
    expect(operator.last?.intent).toEqual({ type: 'load', program: 'city' });
  });

  it('explains instead of acting when it cannot', () => {
    const { ask, world, said } = make();
    ask('clear it away');
    ask('load a dragon');
    world.loaded = 'city';
    ask('the city');
    ask('clear the threads');
    world.busy = true;
    ask('colonnade');
    expect(said).toEqual(['op-nothing', 'op-unknown', 'op-already', 'op-nothing-to-reset', 'op-busy']);
    expect(world.loaded).toBe('city');
  });

  it('clears threads, and clears the world, as two different things', () => {
    const { ask, world, said } = make();
    world.loaded = 'city';
    world.threads = 3;
    ask('clear the threads');
    expect(world.loaded).toBe('city');
    expect(world.threads).toBe(0);
    ask('take it all away');
    expect(world.loaded).toBeNull();
    expect(said).toEqual(['threads-cleared', 'clearing']);
  });

  it('passes on requests for help, quiet and company', () => {
    const { ask, said, gateway, calls } = make();
    ask('help');
    expect(calls()).toBe(1);
    ask('be quiet');
    expect(gateway.isDismissed).toBe(true);
    ask('come back');
    expect(gateway.isDismissed).toBe(false);
    ask('what can you load?');
    expect(said).toEqual(['op-list']);
  });

  it('only ever says lines that exist in the quest manifest', () => {
    const { ask, world, said } = make();
    for (const text of ['city', 'city', 'clear threads', 'colonnade', 'unload', 'unload', 'list', 'nonsense']) ask(text);
    world.busy = true;
    for (const text of ['city', 'unload', 'reset']) ask(text);
    expect(said.filter((key) => !genesisManifest.lines[key])).toEqual([]);
  });
});
