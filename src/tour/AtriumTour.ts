import type * as THREE from 'three';
import { PLACE } from '../brand';
import type { EventBus, WorldEvents } from '../core/EventBus';
import type { ProgramHost } from '../programs/Program';
import { STOP_IDS, isStop, type Atrium, type StopId } from '../programs/Atrium';
import type { LabelSpec } from '../quests/001-invisible-city/InvisibleCityQuest';
import type { QuestAction } from '../quests/000-genesis/GenesisQuest';

/**
 * Whether a stop does the real thing in a small way, or shows what it would be.
 * Said in words on every stop, so nobody takes a sample for a product.
 */
export type StopStatus = 'working' | 'sample';

export interface StopDef {
  /** What the stop is called on its name tag and in Quinn's list. */
  name: string;
  /** The heading on its panel. */
  title: string;
  status: StopStatus;
  /** Exactly what is real here and what is not. */
  statusNote: string;
  body: string[];
}

/** All content here is original and synthetic. Nothing describes a real customer or a real product. */
export const STOPS: Record<StopId, StopDef> = {
  simulation: {
    name: 'Simulations',
    title: 'Step inside a business',
    status: 'working',
    statusNote: 'Working. This opens the real Invisible City exercise, in its guided form.',
    body: [
      'A whole situation, built small enough to walk around: a company, the partners it depends on, and something it cannot see about itself.',
      'You do not read about the problem. You send a payment, watch where it goes, and find out.',
    ],
  },
  film: {
    name: 'Screening room',
    title: 'Watch it happen',
    status: 'working',
    statusNote: 'Working. The film was captured from the simulation itself. It has captions and no narration yet.',
    body: ['Anything worth watching can be watched here: a walkthrough, a customer story, a two-minute explainer before a meeting.'],
  },
  library: {
    name: 'Library',
    title: 'Things to take with you',
    status: 'working',
    statusNote: 'Working. Both files download. They are written from the invented Meridian scenario, not from real material.',
    body: ['What you would want in your hand afterwards: a one-page brief, a guide for the conversation. They are ordinary files and they are yours.'],
  },
  conversation: {
    name: 'Practice room',
    title: 'Practise the conversation',
    status: 'working',
    statusNote: 'Working. The customer is scripted and follows what you type by key words, so it will sometimes not follow you. A live customer that listens and answers in a voice is not built.',
    body: ['A customer sits across from you, answers what you say, and pushes back. Say it in your own words or pick a line. At the end you see what the conversation touched. Nothing is scored.'],
  },
  window: {
    name: 'Window',
    title: 'A page, inside the world',
    status: 'sample',
    statusNote: 'Sample. This shows a page that ships with QuestWorld. Most outside sites refuse to be shown inside another page.',
    body: ['A tool, a reference page or a form can open here without leaving the place you are in.'],
  },
  trail: {
    name: 'Your trail',
    title: 'Where you have been',
    status: 'working',
    statusNote: 'Working. Built from this visit only. It is kept while this page is open and nowhere else.',
    body: ['What you opened and what you noticed, in order. Take a copy if you want one.'],
  },
};

export interface StopView extends StopDef {
  id: StopId;
  index: number;
  total: number;
}

export interface TourHooks {
  /** The visitor chose to step into the simulation from its stop. */
  enterSimulation(): void;
  /** A stop was opened for the first time in this visit. */
  opened?(id: StopId): void;
  /** A stop was opened: the view may turn to it. `at` is the middle of its emblem. */
  face?(at: { x: number; y: number; z: number }): void;
}

/**
 * The tour of the Atrium: which stop is open, which have been seen, and what the next step
 * is. It decides nothing about how a stop looks; the panel reads `view` and draws it.
 */
export class AtriumTour {
  /** True from the moment the Atrium starts to arrive until it starts to leave. */
  active = false;
  private openId: StopId | null = null;
  private seen = new Set<StopId>();
  private said = new Set<string>();
  private started = false;
  private finished = false;

  constructor(
    private bus: EventBus<WorldEvents>,
    private host: ProgramHost,
    private atrium: Atrium,
    private hooks: TourHooks,
  ) {
    bus.on('program', (e) => {
      if (e.id !== atrium.id) return;
      if (e.phase === 'loading') {
        this.clear();
        this.active = true;
        // Held back until everything has arrived, like any card.
        bus.emit('story:beat', { kind: 'chapter', label: PLACE, title: 'What this place can do', line: 'Each one works, in a small way. Click any of them.', delay: 0.6, fresh: true });
      } else if (e.phase === 'unloading') {
        this.active = false;
        this.clear();
      }
    });
  }

  private clear(): void {
    this.openId = null;
    this.atrium.active = null;
    this.started = false;
    this.finished = false;
    this.said.clear();
  }

  /** Puts the tour back to how it was on arrival, without leaving. The Run uses it when it ends. */
  forget(): void {
    this.clear();
    this.seen.clear();
    this.changed();
  }

  /** Leaving altogether: the trail of what was seen goes too. */
  reset(): void {
    this.active = false;
    this.clear();
    this.seen.clear();
  }

  private get ready(): boolean {
    return this.active && this.host.readyId === this.atrium.id;
  }

  private changed(): void {
    this.bus.emit('quest:changed', {});
  }

  /** The stops opened during this visit, in the order they stand. */
  get visited(): StopId[] {
    return STOP_IDS.filter((id) => this.seen.has(id));
  }

  get open(): StopId | null {
    return this.openId;
  }

  /** Opens a stop. Looking is never refused once the Atrium has arrived. */
  show(id: unknown): boolean {
    if (!this.ready || !isStop(id)) return false;
    this.started = true;
    this.finished = false;
    if (this.openId !== id) {
      this.openId = id;
      this.atrium.active = id;
      if (!this.seen.has(id)) {
        this.seen.add(id);
        this.hooks.opened?.(id);
      }
      const at = this.atrium.anchor(id);
      this.bus.emit('moment', { id: 'focus', at: { x: at.x, y: at.y, z: at.z } });
      this.hooks.face?.({ x: at.x, y: at.y, z: at.z });
      // Quinn says what each one is the first time, and then leaves the visitor to it.
      if (!this.said.has(id)) {
        this.said.add(id);
        // A visitor who moves on quickly hears about where they are, not where they were.
        this.bus.emit('companion:cue', { key: `atrium-${id}`, delay: 0.4, interrupt: true });
      }
      this.changed();
    }
    return true;
  }

  close(): boolean {
    if (!this.openId) return false;
    this.openId = null;
    this.atrium.active = null;
    this.changed();
    return true;
  }

  /** The stop after the one that is open, or the first. Null after the last. */
  private get following(): StopId | null {
    if (!this.openId) return STOP_IDS[0];
    return STOP_IDS[STOP_IDS.indexOf(this.openId) + 1] ?? null;
  }

  /** Moves the tour on by one stop, or ends it after the last. */
  next(): boolean {
    if (!this.ready) return false;
    const to = this.following;
    if (to) return this.show(to);
    this.close();
    this.finished = true;
    this.bus.emit('companion:cue', { key: 'atrium-done', delay: 0.4, interrupt: true });
    this.changed();
    return true;
  }

  /** Steps into the simulation from its stop. */
  enterSimulation(): boolean {
    if (!this.ready || this.host.busy) return false;
    this.hooks.enterSimulation();
    return true;
  }

  /** What the pill at the bottom offers: always the next step of the tour. */
  offer(): { prompt: string; run(): void } | null {
    if (!this.ready || this.finished) return null;
    if (!this.started) return { prompt: 'Start the tour', run: () => void this.next() };
    const to = this.following;
    if (!to) return { prompt: 'Finish the tour', run: () => void this.next() };
    return { prompt: `Next: ${STOPS[to].name}`, run: () => void this.next() };
  }

  tip(): string | null {
    if (!this.ready) return null;
    if (!this.started) return 'Click any of the six, or start the tour below.';
    return null;
  }

  /** The open stop, as the panel shows it. */
  get view(): StopView | null {
    const id = this.openId;
    if (!id || !this.ready) return null;
    return { id, index: STOP_IDS.indexOf(id) + 1, total: STOP_IDS.length, ...STOPS[id] };
  }

  labels(): LabelSpec[] {
    if (!this.active || this.host.presence < 0.98) return [];
    return STOP_IDS.map((id) => ({ id, at: this.atrium.anchor(id).clone().setY(this.atrium.anchor(id).y + 0.95), title: STOPS[id].name, sub: STOPS[id].status === 'working' ? 'Working' : 'Sample', reach: null, alpha: 1 }));
  }

  pick(origin: THREE.Vector3, direction: THREE.Vector3): string | null {
    return this.ready ? this.atrium.pick(origin, direction) : null;
  }

  /** Everything that can be done here, as plain actions: no pointing or walking needed. */
  actions(): QuestAction[] {
    if (!this.ready) return [];
    const list: QuestAction[] = [];
    const offered = this.offer();
    if (offered) list.push({ id: 'tour:next', label: offered.prompt, run: offered.run });
    if (this.openId === 'simulation') list.push({ id: 'tour:enter', label: 'Step into the Invisible City', run: () => void this.enterSimulation() });
    for (const id of STOP_IDS) {
      if (id !== this.openId) list.push({ id: `stop:${id}`, label: `Show me: ${STOPS[id].name}`, run: () => void this.show(id) });
    }
    return list;
  }

  /** For diagnostics and tests. */
  snapshot(): Record<string, unknown> {
    return { active: this.active, open: this.openId, seen: this.visited, started: this.started, finished: this.finished };
  }
}
