import { describe, expect, it } from 'vitest';
import { voicePlacement } from '../src/audio/AudioEngine';
import { EventBus, type WorldEvents } from '../src/core/EventBus';
import { VIEW_HEIGHTS, viewFor } from '../src/core/PlayerController';
import { QuestRuntime, chaptersOf } from '../src/core/QuestRuntime';
import { Story } from '../src/core/Story';
import { genesisManifest } from '../src/quests/000-genesis/manifest';
import { invisibleCityManifest } from '../src/quests/001-invisible-city/manifest';

const make = () => {
  const bus = new EventBus<WorldEvents>();
  const quest = new QuestRuntime(genesisManifest, bus);
  const story = new Story(quest, bus);
  const beats: WorldEvents['story:beat'][] = [];
  bus.on('story:beat', (b) => beats.push(b));
  return { quest, story, beats, titles: () => beats.map((b) => `${b.kind}: ${b.title}`) };
};

describe('Story', () => {
  it('opens the first chapter when the experience begins, and only once', () => {
    const { story, titles } = make();
    story.begin();
    story.begin();
    expect(titles()).toEqual(['chapter: The Canvas']);
    expect(story.chapter).toMatchObject({ index: 1, total: 3, title: 'The Canvas' });
  });

  it('opens a chapter the first time its state is reached, not every time', () => {
    const { quest, story, titles } = make();
    story.begin();
    quest.dispatch('simulation-loaded');
    quest.dispatch('take-thread');
    quest.dispatch('settle');
    quest.dispatch('take-thread');
    quest.dispatch('all-connected');
    expect(titles()).toEqual(['chapter: The Canvas', 'chapter: A city in small', 'chapter: Everyone, reachable']);
    expect(story.chapter?.index).toBe(3);
  });

  it('labels a chapter with its quest and its number in words', () => {
    const { quest, story, beats } = make();
    story.begin();
    quest.enter(invisibleCityManifest);
    expect(beats.at(-1)).toMatchObject({ kind: 'chapter', label: 'The Invisible City · Chapter one', title: 'Meridian Financial', fresh: true });
  });

  it('tells the seven chapters of Quest 001 in order', () => {
    const { quest, story, titles } = make();
    story.begin();
    quest.enter(invisibleCityManifest);
    for (const event of ['payment-sent', 'route-understood', 'lens-on', 'discovered', 'consequence-seen', 'seller-shift', 'reflected']) quest.dispatch(event);
    expect(titles().slice(1)).toEqual(chaptersOf(invisibleCityManifest).map((c) => `chapter: ${c.title}`));
    expect(chaptersOf(invisibleCityManifest)).toHaveLength(7);
    expect(story.chapter).toMatchObject({ index: 7, total: 7, title: 'See like a seller' });
  });

  it('starts the story over when the quest is started over or entered again', () => {
    const { quest, story, titles, beats } = make();
    story.begin();
    quest.enter(invisibleCityManifest);
    quest.dispatch('payment-sent');
    quest.dispatch('quest-reset');
    expect(titles().at(-1)).toBe('chapter: Meridian Financial');
    expect(beats.at(-1)?.fresh).toBe(true);
    expect(story.chapter?.index).toBe(1);
    quest.leave();
    quest.enter(invisibleCityManifest);
    expect(titles().filter((t) => t === 'chapter: Meridian Financial')).toHaveLength(3);
  });

  it('does not repeat the home quest chapters when another quest is left', () => {
    const { quest, story, titles } = make();
    story.begin();
    quest.enter(invisibleCityManifest);
    quest.leave();
    expect(titles().filter((t) => t === 'chapter: The Canvas')).toHaveLength(1);
  });

  it('announces a named beat of the quest in force, and refuses one it does not have', () => {
    const { quest, story, beats } = make();
    story.begin();
    expect(story.beat('so-close')).toBe(false);
    quest.enter(invisibleCityManifest);
    expect(story.beat('so-close', 2)).toBe(true);
    expect(beats.at(-1)).toMatchObject({ kind: 'thought', label: "Meridian's CTO", title: 'I never knew we were this close.', delay: 2 });
    expect(story.beat('constructor')).toBe(false);
  });
});

describe('the scripts', () => {
  const manifests = [genesisManifest, invisibleCityManifest];
  const everyLine = manifests.flatMap((m) => [
    ...Object.values(m.lines).flat(),
    ...Object.values(m.states).flatMap((s) => [...s.hints.map((h) => h.text), s.objective, s.chapter?.title ?? '', s.chapter?.line ?? '']),
    ...Object.values(m.beats ?? {}).flatMap((b) => [b.title, b.line ?? '']),
  ]);

  it('carry the three realizations of Quest 001 word for word', () => {
    const thoughts = Object.values(invisibleCityManifest.beats ?? {}).filter((b) => b.kind === 'thought').map((b) => b.title);
    expect(thoughts).toEqual(['I never knew we were this close.', "Why aren't we already connected?", 'What else could we make possible?']);
  });

  it('invent no figures and promise no speed', () => {
    for (const line of everyLine) {
      expect(line, line).not.toMatch(/\d|%|millisecond|latency|faster|quicker|slower|speed|saving|guarantee/i);
    }
  });

  it("keep Quinn's spoken turns short", () => {
    for (const m of manifests) for (const line of Object.values(m.lines).flat()) expect(line.length, line).toBeLessThanOrEqual(110);
  });

  it('do not call the networks a payment passes through bad', () => {
    expect(invisibleCityManifest.lines.segment.join(' ')).toMatch(/Nothing wrong with it/);
  });
});

describe('the height of the view', () => {
  it('is exactly the eye at eye level', () => {
    expect(viewFor(0)).toEqual({ back: 0, up: 0, lead: 0, pitch: 0 });
  });

  it('rises and pulls back steadily, and looks further down the higher it goes', () => {
    let last = viewFor(0);
    for (let l = 0.1; l <= 1.0001; l += 0.1) {
      const v = viewFor(l);
      expect(v.up).toBeGreaterThan(last.up);
      expect(v.pitch).toBeLessThan(last.pitch);
      last = v;
    }
    expect(viewFor(VIEW_HEIGHTS.above).pitch).toBeLessThan(-1);
    expect(viewFor(VIEW_HEIGHTS.above).up).toBeGreaterThan(viewFor(VIEW_HEIGHTS.above).back * 2);
  });

  it('stays within its range whatever it is asked for', () => {
    expect(viewFor(-3)).toEqual(viewFor(0));
    expect(viewFor(9)).toEqual(viewFor(1));
  });

  it('keeps the player in front of the camera at every height', () => {
    for (let l = 0; l <= 1.0001; l += 0.05) expect(viewFor(l).back).toBeGreaterThanOrEqual(0);
  });
});

describe("where Quinn's voice sits", () => {
  const ears = { x: 0, y: 1.6, z: 0 };
  const ahead = { x: 0, y: 0, z: -1 };

  it('leans toward the side Quinn is on, and never hard over', () => {
    const right = voicePlacement(ears, ahead, { x: 6, y: 1.5, z: 0 });
    const left = voicePlacement(ears, ahead, { x: -6, y: 1.5, z: 0 });
    expect(right.pan).toBeGreaterThan(0.2);
    expect(left.pan).toBeCloseTo(-right.pan);
    expect(Math.abs(right.pan)).toBeLessThanOrEqual(0.33);
  });

  it('is centred when Quinn is straight ahead, behind, or at the listener', () => {
    expect(voicePlacement(ears, ahead, { x: 0, y: 1.5, z: -4 }).pan).toBeCloseTo(0);
    expect(voicePlacement(ears, ahead, { x: 0, y: 1.5, z: 4 }).pan).toBeCloseTo(0);
    expect(voicePlacement(ears, ahead, { ...ears }).pan).toBe(0);
  });

  it('follows the way the listener is facing', () => {
    const facingRight = { x: 1, y: 0, z: 0 };
    expect(voicePlacement(ears, facingRight, { x: 0, y: 1.5, z: 5 }).pan).toBeGreaterThan(0.2);
  });

  it('is full when close, eases back with distance, and is never lost', () => {
    expect(voicePlacement(ears, ahead, { x: 1, y: 1.5, z: -2 }).gain).toBe(1);
    const far = voicePlacement(ears, ahead, { x: 0, y: 1.5, z: -14 }).gain;
    expect(far).toBeLessThan(1);
    expect(voicePlacement({ x: 0, y: 30, z: 40 }, ahead, { x: 0, y: 1.5, z: 0 }).gain).toBe(0.55);
  });
});
