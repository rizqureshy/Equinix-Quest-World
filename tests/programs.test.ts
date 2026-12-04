import { describe, expect, it } from 'vitest';
import type * as THREE from 'three';
import { EventBus, type WorldEvents } from '../src/core/EventBus';
import { ProgramHost, type Program } from '../src/programs/Program';
import { CityGraph } from '../src/programs/city/graph';
import { createReveal } from '../src/world/materialize';
import { Color } from 'three';

const NODES = ['exchange', 'harbour', 'works', 'archive', 'garden'];

describe('CityGraph', () => {
  it('starts with every place alone', () => {
    const g = new CityGraph(NODES);
    expect(g.size).toBe(0);
    expect(g.components().length).toBe(5);
    expect(g.allConnected).toBe(false);
    expect(NODES.some((n) => g.alive(n))).toBe(false);
  });

  it('adds a thread, and takes the same thread away again', () => {
    const g = new CityGraph(NODES);
    expect(g.toggle('exchange', 'harbour')).toBe('added');
    expect(g.has('harbour', 'exchange')).toBe(true);
    expect(g.alive('harbour')).toBe(true);
    expect(g.alive('works')).toBe(false);
    expect(g.toggle('harbour', 'exchange')).toBe('removed');
    expect(g.size).toBe(0);
    expect(g.alive('harbour')).toBe(false);
  });

  it('refuses a thread to itself or to somewhere that does not exist', () => {
    const g = new CityGraph(NODES);
    expect(g.toggle('works', 'works')).toBe('refused');
    expect(g.toggle('works', 'moon')).toBe('refused');
    expect(g.toggle('__proto__', 'works')).toBe('refused');
    expect(g.size).toBe(0);
  });

  it('lets places reach each other through the middle', () => {
    const g = new CityGraph(NODES);
    g.toggle('exchange', 'harbour');
    expect(g.indirectPairs()).toBe(0);
    g.toggle('exchange', 'works');
    expect(g.reachable('harbour', 'works')).toBe(true);
    expect(g.has('harbour', 'works')).toBe(false);
    expect(g.indirectPairs()).toBe(1);
  });

  it('connects everyone through one shared place with four threads, not ten', () => {
    const hub = new CityGraph(NODES);
    for (const n of NODES.slice(1)) hub.toggle('exchange', n);
    expect(hub.allConnected).toBe(true);
    expect(hub.size).toBe(4);
    // Every pair that is not through the exchange directly: 10 pairs in all, 4 direct.
    expect(hub.indirectPairs()).toBe(6);

    const mesh = new CityGraph(NODES);
    for (let i = 0; i < NODES.length; i++) for (let j = i + 1; j < NODES.length; j++) mesh.toggle(NODES[i], NODES[j]);
    expect(mesh.allConnected).toBe(true);
    expect(mesh.size).toBe(10);
  });

  it('goes quiet again when the thread that held it together is taken', () => {
    const g = new CityGraph(NODES);
    for (const n of NODES.slice(1)) g.toggle('exchange', n);
    g.toggle('exchange', 'garden');
    expect(g.allConnected).toBe(false);
    expect(g.alive('garden')).toBe(false);
    expect(g.alive('harbour')).toBe(true);
  });

  it('finds the nearest place still out of reach', () => {
    const g = new CityGraph(NODES);
    const distance = (n: string): number => NODES.indexOf(n);
    // Nothing carried: the nearest place that reaches no one.
    expect(g.nearestUnreached(null, distance)).toBe('exchange');
    g.toggle('exchange', 'harbour');
    expect(g.nearestUnreached(null, distance)).toBe('works');
    // Carrying from the exchange: the harbour is already reachable, so it is skipped.
    expect(g.nearestUnreached('exchange', distance)).toBe('works');
    for (const n of NODES.slice(2)) g.toggle('exchange', n);
    expect(g.nearestUnreached('exchange', distance)).toBeNull();
  });
});

describe('ProgramHost', () => {
  const fakeProgram = (id: string, log: string[]): Program => ({
    id,
    title: id,
    description: '',
    group: {} as THREE.Group,
    reveal: createReveal(new Color(1, 0, 0)),
    reach: 10,
    obstacles: [{ x: 1, z: 1, r: 1 }],
    place: () => log.push(`${id}:place`),
    update: () => {},
    onReady: () => log.push(`${id}:ready`),
    onUnload: () => log.push(`${id}:unload`),
  });

  const make = () => {
    const log: string[] = [];
    const bus = new EventBus<WorldEvents>();
    const scene = { children: new Set<unknown>(), add(o: unknown) { this.children.add(o); }, remove(o: unknown) { this.children.delete(o); } };
    bus.on('program', (e) => log.push(`${e.id}>${e.phase}`));
    const a = fakeProgram('a', log);
    const b = fakeProgram('b', log);
    const host = new ProgramHost(scene as unknown as THREE.Scene, bus, [a, b]);
    const run = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 0.1) host.update(0.1, t, false);
    };
    return { host, log, scene, run, a, b };
  };
  const at = { x: 0, z: 0 };

  it('starts empty and lists what it can load', () => {
    const { host } = make();
    expect(host.phase).toBe('empty');
    expect(host.loaded).toBeNull();
    expect(host.list().map((p) => p.id)).toEqual(['a', 'b']);
    expect(host.has('a')).toBe(true);
    expect(host.has('nope')).toBe(false);
  });

  it('brings a program in over time, and only then calls it ready', () => {
    const { host, log, scene, run, a } = make();
    expect(host.load('a', at, 0)).toBeNull();
    expect(host.phase).toBe('loading');
    expect(host.busy).toBe(true);
    expect(host.readyId).toBeNull();
    expect(scene.children.has(a.group)).toBe(true);
    expect(host.obstacles.length).toBe(1);
    run(2);
    expect(host.phase).toBe('loading');
    expect(host.presence).toBeGreaterThan(0.2);
    expect(host.presence).toBeLessThan(1);
    run(4);
    expect(host.readyId).toBe('a');
    expect(a.reveal.front.value).toBeGreaterThan(a.reach);
    expect(log).toEqual(['a:place', 'a>loading', 'a:ready', 'a>ready']);
  });

  it('refuses what it cannot do', () => {
    const { host, run } = make();
    expect(host.load('nope', at, 0)).toBe('unknown_program');
    expect(host.unload()).toBe('nothing_loaded');
    host.load('a', at, 0);
    expect(host.load('b', at, 0)).toBe('busy');
    expect(host.unload()).toBe('busy');
    run(6);
    expect(host.load('a', at, 0)).toBe('already_loaded');
  });

  it('takes a program away and leaves nothing behind', () => {
    const { host, log, scene, run } = make();
    host.load('a', at, 0);
    run(6);
    log.length = 0;
    expect(host.unload()).toBeNull();
    expect(host.phase).toBe('unloading');
    run(4);
    expect(host.phase).toBe('empty');
    expect(host.loaded).toBeNull();
    expect(scene.children.size).toBe(0);
    expect(host.obstacles).toEqual([]);
    expect(log).toEqual(['a:unload', 'a>unloading', 'a>gone']);
  });

  it('swaps one program for another: out first, then in', () => {
    const { host, log, run } = make();
    host.load('a', at, 0);
    run(6);
    log.length = 0;
    expect(host.load('b', at, 0)).toBeNull();
    expect(host.swapping).toBe(true);
    run(10);
    expect(host.readyId).toBe('b');
    expect(host.swapping).toBe(false);
    expect(log).toEqual(['a:unload', 'a>unloading', 'a>gone', 'b:place', 'b>loading', 'b:ready', 'b>ready']);
  });

  it('reset empties the world at once', () => {
    const { host, scene } = make();
    host.load('a', at, 0);
    host.reset();
    expect(host.phase).toBe('empty');
    expect(host.loaded).toBeNull();
    expect(scene.children.size).toBe(0);
  });
});
