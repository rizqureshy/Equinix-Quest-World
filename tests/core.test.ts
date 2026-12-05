import { describe, expect, it } from 'vitest';
import { InteractionSystem, type Interactable } from '../src/core/Interaction';
import { angleDelta, damp, mulberry32, smoothstep } from '../src/core/math';
import { resolveCollisions, steer, yawToward } from '../src/core/navigation';
import { Settings, type StorageLike } from '../src/core/Settings';

describe('navigation', () => {
  const obstacle = { x: 0, z: 0, r: 5 };

  it('keeps the player inside the walkable bounds', () => {
    const p = resolveCollisions({ x: 100, z: 0 }, [], 36.6, 0.45);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(36.15);
  });

  it('pushes the player out of obstacles along the contact normal', () => {
    const p = resolveCollisions({ x: 3, z: 0 }, [obstacle], 40, 0.45);
    expect(p.x).toBeCloseTo(5.45);
    expect(p.z).toBeCloseTo(0);
  });

  it('does not produce NaN when exactly at an obstacle centre', () => {
    const p = resolveCollisions({ x: 0, z: 0 }, [obstacle], 40);
    expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(5.4);
  });

  it('steers straight when nothing is in the way', () => {
    const d = steer({ x: -20, z: 20 }, { x: 20, z: 20 }, [obstacle]);
    expect(d.x).toBeCloseTo(1);
    expect(d.z).toBeCloseTo(0);
  });

  it('bends around an obstacle that blocks the straight line', () => {
    const d = steer({ x: -20, z: 1 }, { x: 20, z: 1 }, [obstacle]);
    expect(d.x).toBeGreaterThan(0);
    // The start is slightly on the +z side, so the shorter detour is toward +z.
    expect(d.z).toBeGreaterThan(0.1);
  });

  it('does not treat the destination itself as a blocker', () => {
    const d = steer({ x: -20, z: 0 }, { x: -5.5, z: 0 }, [obstacle]);
    expect(d.x).toBeCloseTo(1);
  });

  it('reaches a target on the far side of an obstacle by repeated steering', () => {
    let pos = { x: -20, z: 0.5 };
    const target = { x: 20, z: 0 };
    for (let i = 0; i < 400 && Math.hypot(target.x - pos.x, target.z - pos.z) > 0.5; i++) {
      const d = steer(pos, target, [obstacle]);
      pos = resolveCollisions({ x: pos.x + d.x * 0.15, z: pos.z + d.z * 0.15 }, [obstacle], 40);
    }
    expect(Math.hypot(target.x - pos.x, target.z - pos.z)).toBeLessThanOrEqual(0.5);
  });

  it('computes yaw with 0 facing -z', () => {
    expect(yawToward({ x: 0, z: 0 }, { x: 0, z: -1 })).toBeCloseTo(0);
    expect(yawToward({ x: 0, z: 0 }, { x: -1, z: 0 })).toBeCloseTo(Math.PI / 2);
  });
});

describe('InteractionSystem', () => {
  const item = (id: string, x: number, z: number, usable = true): Interactable => ({
    id,
    x,
    z,
    y: 1,
    range: 3.6,
    prompt: () => (usable ? `Use ${id}` : null),
    onInteract: () => used.push(id),
  });
  let used: string[] = [];

  it('focuses the nearest usable thing in front of the player', () => {
    const sys = new InteractionSystem();
    sys.add(item('far', 0, -3.4));
    sys.add(item('near', 0.5, -2));
    sys.update({ x: 0, z: 0 }, { x: 0, z: -1 });
    expect(sys.focused?.id).toBe('near');
  });

  it('ignores things that are out of range, behind the player, or unusable', () => {
    const sys = new InteractionSystem();
    sys.add(item('too-far', 0, -5));
    sys.add(item('behind', 0, 3));
    sys.add(item('locked', 0, -2, false));
    sys.update({ x: 0, z: 0 }, { x: 0, z: -1 });
    expect(sys.focused).toBeNull();
  });

  it('still focuses something very close even at the edge of view', () => {
    const sys = new InteractionSystem();
    sys.add(item('beside', 1.5, 0));
    sys.update({ x: 0, z: 0 }, { x: 0, z: -1 });
    expect(sys.focused?.id).toBe('beside');
  });

  it('only interacts when something is focused', () => {
    used = [];
    const sys = new InteractionSystem();
    sys.add(item('thing', 0, -2));
    expect(sys.interact()).toBe(false);
    sys.update({ x: 0, z: 0 }, { x: 0, z: -1 });
    expect(sys.interact()).toBe(true);
    expect(used).toEqual(['thing']);
  });

  it('reports when focus changes', () => {
    const sys = new InteractionSystem();
    sys.add(item('thing', 0, -2));
    expect(sys.update({ x: 0, z: 0 }, { x: 0, z: -1 })).toBe(true);
    expect(sys.update({ x: 0, z: 0 }, { x: 0, z: -1 })).toBe(false);
    expect(sys.update({ x: 0, z: 20 }, { x: 0, z: -1 })).toBe(true);
  });
});

describe('Settings', () => {
  const memory = (): StorageLike & { data: Record<string, string> } => ({
    data: {},
    getItem(k) {
      return this.data[k] ?? null;
    },
    setItem(k, v) {
      this.data[k] = v;
    },
  });

  it('starts from defaults and honours the system reduced-motion preference', () => {
    expect(new Settings(null).get('reducedMotion')).toBe(false);
    expect(new Settings(null, true).get('reducedMotion')).toBe(true);
  });

  it('persists preferences and nothing else', () => {
    const store = memory();
    const a = new Settings(store);
    a.set('muted', true);
    a.set('volume', 0.4);
    const b = new Settings(store);
    expect(b.get('muted')).toBe(true);
    expect(b.get('volume')).toBe(0.4);
    expect(Object.keys(JSON.parse(Object.values(store.data)[0])).sort()).toEqual(
      ['autoView', 'largeCaptions', 'muted', 'quinnQuiet', 'reducedMotion', 'voiceInput', 'volume'].sort(),
    );
  });

  it('survives corrupt or hostile stored values', () => {
    const store = memory();
    store.data['questworld.settings.v1'] = '{"volume":"loud","muted":1,"extra":true}';
    const s = new Settings(store);
    expect(s.get('volume')).toBe(0.8);
    expect(s.get('muted')).toBe(false);
    store.data['questworld.settings.v1'] = 'not json';
    expect(() => new Settings(store)).not.toThrow();
  });

  it('works when storage throws', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const s = new Settings(broken);
    expect(() => s.set('muted', true)).not.toThrow();
    expect(s.get('muted')).toBe(true);
  });

  it('notifies listeners only on real changes', () => {
    const s = new Settings(null);
    const seen: string[] = [];
    s.onChange((_d, key) => seen.push(key));
    s.set('muted', false);
    s.set('muted', true);
    expect(seen).toEqual(['muted']);
  });
});

describe('math', () => {
  it('smoothstep clamps and eases', () => {
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5);
  });
  it('damp converges without overshoot', () => {
    let v = 0;
    for (let i = 0; i < 200; i++) v = damp(v, 1, 9, 1 / 60);
    expect(v).toBeGreaterThan(0.999);
    expect(v).toBeLessThanOrEqual(1);
  });
  it('angleDelta takes the short way round', () => {
    expect(angleDelta(3, -3)).toBeCloseTo(Math.PI * 2 - 6);
  });
  it('the seeded generator is deterministic', () => {
    const a = mulberry32(1);
    const b = mulberry32(1);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
