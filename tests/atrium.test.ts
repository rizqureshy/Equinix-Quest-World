import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { EventBus, type WorldEvents } from '../src/core/EventBus';
import { ProgramHost, type Program } from '../src/programs/Program';
import { Atrium, STOP_IDS, isStop, type StopId } from '../src/programs/Atrium';
import { AtriumTour, STOPS } from '../src/tour/AtriumTour';
import { CONVERSATION } from '../src/tour/conversation';
import { parseRequest } from '../src/operator/intents';
import { genesisManifest } from '../src/quests/000-genesis/manifest';

const make = () => {
  const bus = new EventBus<WorldEvents>();
  const scene = { add() {}, remove() {} } as unknown as THREE.Scene;
  const atrium = new Atrium();
  const host = new ProgramHost(scene, bus, [atrium]);
  const log: string[] = [];
  const cues: WorldEvents['companion:cue'][] = [];
  const beats: WorldEvents['story:beat'][] = [];
  bus.on('companion:cue', (c) => cues.push(c));
  bus.on('story:beat', (b) => beats.push(b));
  const tour = new AtriumTour(bus, host, atrium, {
    enterSimulation: () => log.push('enter'),
    opened: (id) => log.push(`opened:${id}`),
    face: () => log.push('face'),
  });
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 0.1) host.update(0.1, t, false);
  };
  const arrive = (): void => {
    host.load(atrium.id, { x: 0, z: 0 }, 0);
    run(6);
  };
  return { bus, host, atrium, tour, log, cues, beats, run, arrive };
};

describe('The Atrium', () => {
  it('stands six stops in an arc in front of the visitor, all within one look', () => {
    const atrium = new Atrium();
    atrium.place({ x: 3, z: -2 }, 0);
    expect(atrium.obstacles.length).toBe(STOP_IDS.length);
    for (const id of STOP_IDS) {
      const a = atrium.anchor(id);
      // In front (towards -z), and no more than about 35 degrees to either side.
      const angle = Math.atan2(a.x - 3, -(a.z + 2));
      expect(a.z, id).toBeLessThan(-2);
      expect(Math.abs(angle), id).toBeLessThan((35 * Math.PI) / 180);
    }
    // In the order Quinn shows them, left to right.
    const xs = STOP_IDS.map((id) => atrium.anchor(id).x);
    expect([...xs].sort((p, q) => p - q)).toEqual(xs);
  });

  it('finds the stop a look lands on, and nothing when the look misses', () => {
    const atrium = new Atrium();
    atrium.place({ x: 0, z: 0 }, 0);
    const eye = new THREE.Vector3(0, 1.6, 0);
    for (const id of STOP_IDS) {
      const to = atrium.anchor(id).clone().sub(eye).normalize();
      expect(atrium.pick(eye, to)).toBe(id);
    }
    expect(atrium.pick(eye, new THREE.Vector3(0, 0, 1))).toBeNull();
    expect(atrium.pick(eye, new THREE.Vector3(0, 1, 0))).toBeNull();
  });

  it('is not meant to be seen from above: the view stays where the visitor has it', () => {
    const atrium: Program = new Atrium();
    expect(atrium.viewHeight).toBeUndefined();
  });
});

describe('The tour of the Atrium', () => {
  it('does nothing until the Atrium has arrived', () => {
    const { tour, host, atrium } = make();
    expect(tour.active).toBe(false);
    expect(tour.show('film')).toBe(false);
    expect(tour.offer()).toBeNull();
    host.load(atrium.id, { x: 0, z: 0 }, 0);
    expect(tour.active).toBe(true);
    expect(tour.show('film')).toBe(false);
    expect(tour.offer()).toBeNull();
    expect(tour.labels()).toEqual([]);
  });

  it('welcomes the visitor by name of the place, once, as it arrives', () => {
    const { beats, arrive } = make();
    arrive();
    expect(beats.length).toBe(1);
    expect(beats[0].label).toBe('Equinix QuestWorld');
    expect(beats[0].kind).toBe('chapter');
  });

  it('walks all six in order from the one button, and then ends', () => {
    const { tour, arrive, cues, log } = make();
    arrive();
    expect(tour.offer()?.prompt).toBe('Start the tour');
    expect(tour.tip()).toMatch(/Click any of the six/);
    const seen: (StopId | null)[] = [];
    for (let i = 0; i < STOP_IDS.length; i += 1) {
      tour.offer()!.run();
      seen.push(tour.open);
    }
    expect(seen).toEqual([...STOP_IDS]);
    expect(tour.tip()).toBeNull();
    expect(tour.offer()?.prompt).toBe('Finish the tour');
    tour.offer()!.run();
    expect(tour.open).toBeNull();
    expect(tour.offer()).toBeNull();
    expect(tour.visited).toEqual([...STOP_IDS]);
    expect(log.filter((l) => l.startsWith('opened:')).map((l) => l.slice(7))).toEqual([...STOP_IDS]);
    expect(cues.map((c) => c.key)).toEqual([...STOP_IDS.map((id) => `atrium-${id}`), 'atrium-done']);
    // Each line replaces the one before, so Quinn never talks about a stop that has been left.
    expect(cues.every((c) => c.interrupt)).toBe(true);
  });

  it('names the next stop on the button', () => {
    const { tour, arrive } = make();
    arrive();
    tour.show('library');
    expect(tour.offer()?.prompt).toBe(`Next: ${STOPS.conversation.name}`);
  });

  it('lets any stop be opened in any order, and says each one only once', () => {
    const { tour, arrive, cues, log } = make();
    arrive();
    expect(tour.show('window')).toBe(true);
    expect(tour.show('film')).toBe(true);
    expect(tour.show('window')).toBe(true);
    expect(tour.show('nonsense')).toBe(false);
    expect(tour.open).toBe('window');
    expect(cues.map((c) => c.key)).toEqual(['atrium-window', 'atrium-film']);
    expect(log.filter((l) => l.startsWith('opened:'))).toEqual(['opened:window', 'opened:film']);
    // The view is asked to turn every time a different stop opens.
    expect(log.filter((l) => l === 'face').length).toBe(3);
    expect(tour.visited).toEqual(['film', 'window']);
  });

  it('marks the open stop in the world and gives the panel what to draw', () => {
    const { tour, atrium, arrive } = make();
    arrive();
    expect(tour.view).toBeNull();
    tour.show('conversation');
    expect(atrium.active).toBe('conversation');
    expect(tour.view).toMatchObject({ id: 'conversation', index: 4, total: 6, status: 'sample' });
    expect(tour.close()).toBe(true);
    expect(atrium.active).toBeNull();
    expect(tour.view).toBeNull();
    expect(tour.close()).toBe(false);
  });

  it('offers everything as a plain action, so nothing needs pointing', () => {
    const { tour, arrive, log } = make();
    arrive();
    expect(tour.actions().map((a) => a.id)).toEqual(['tour:next', ...STOP_IDS.map((id) => `stop:${id}`)]);
    tour.show('simulation');
    const ids = tour.actions().map((a) => a.id);
    expect(ids).toContain('tour:enter');
    expect(ids).not.toContain('stop:simulation');
    tour.actions().find((a) => a.id === 'tour:enter')!.run();
    expect(log).toContain('enter');
  });

  it('names every stop in the world with whether it works or is a sample', () => {
    const { tour, arrive } = make();
    arrive();
    const labels = tour.labels();
    expect(labels.map((l) => l.id)).toEqual([...STOP_IDS]);
    for (const l of labels) expect(['Working', 'Sample']).toContain(l.sub);
  });

  it('forgets the open stop when the Atrium is taken away, and the trail only on leaving', () => {
    const { tour, host, run, arrive } = make();
    arrive();
    tour.show('film');
    host.unload();
    expect(tour.active).toBe(false);
    expect(tour.open).toBeNull();
    expect(tour.visited).toEqual(['film']);
    run(4);
    tour.reset();
    expect(tour.visited).toEqual([]);
  });
});

describe('What the stops say', () => {
  it('says in words, on every stop, exactly what is real', () => {
    for (const id of STOP_IDS) {
      const stop = STOPS[id];
      expect(isStop(id)).toBe(true);
      expect(stop.statusNote.startsWith(stop.status === 'working' ? 'Working.' : 'Sample.'), id).toBe(true);
      expect(stop.body.length, id).toBeGreaterThan(0);
    }
    // The two that would need a live service or an outside site are not passed off as built.
    expect(STOPS.conversation.status).toBe('sample');
    expect(STOPS.window.status).toBe('sample');
  });

  it('has a line from Quinn for the arrival, every stop and the end', () => {
    const keys = ['load-atrium', 'atrium-ready', ...STOP_IDS.map((id) => `atrium-${id}`), 'atrium-done'];
    expect(keys.filter((k) => !genesisManifest.lines[k]?.length)).toEqual([]);
  });

  it('makes no claim of a number: no speeds, savings or percentages anywhere in the tour', () => {
    const text = [
      ...Object.values(STOPS).flatMap((s) => [s.title, s.statusNote, ...s.body]),
      ...Object.values(CONVERSATION).flatMap((t) => [t.customer, t.note ?? '', ...(t.choices?.map((c) => c.say) ?? [])]),
    ].join(' ');
    expect(text).not.toMatch(/\d+\s*(ms|milliseconds|%|percent|x faster)/i);
    expect(text).not.toMatch(/\$\s*\d/);
  });
});

describe('The practice conversation', () => {
  it('always leads somewhere: every choice goes to a turn that exists', () => {
    for (const [key, turn] of Object.entries(CONVERSATION)) {
      for (const c of turn.choices ?? []) expect(CONVERSATION[c.to], `${key} -> ${c.to}`).toBeDefined();
    }
  });

  it('ends every path with an observation, and never with a score', () => {
    const endings = Object.values(CONVERSATION).filter((t) => !t.choices);
    expect(endings.length).toBeGreaterThanOrEqual(4);
    for (const end of endings) {
      expect(end.note?.length ?? 0).toBeGreaterThan(20);
      expect(end.note).not.toMatch(/score|points|correct|wrong|\d/i);
    }
  });

  it('can be played from the start to every ending', () => {
    const reached = new Set<string>();
    const walk = (key: string): void => {
      if (reached.has(key)) return;
      reached.add(key);
      for (const c of CONVERSATION[key].choices ?? []) walk(c.to);
    };
    walk('start');
    expect([...reached].sort()).toEqual(Object.keys(CONVERSATION).sort());
  });
});

describe('Asking Quinn for the tour', () => {
  it('understands the ways a visitor might ask to be shown round', () => {
    for (const text of ['show me what is possible', 'what are the possibilities here', 'give me the tour', 'take me to the atrium', 'show me around']) {
      expect(parseRequest(text), text).toEqual({ type: 'load', program: 'atrium' });
    }
  });

  it('still hears the other programs by their own names', () => {
    expect(parseRequest('show me the city')).toEqual({ type: 'load', program: 'city' });
    expect(parseRequest('load the invisible city')).toMatchObject({ type: 'load' });
  });
});
