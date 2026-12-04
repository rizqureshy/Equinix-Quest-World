import type { EventBus, WorldEvents } from '../core/EventBus';
import type { QuestRuntime } from '../core/QuestRuntime';
import type { CompanionGateway } from './CompanionGateway';
import type { Quinn } from './Quinn';

export interface Voice {
  /**
   * Speaks a line. Returns the length of the recording in seconds, or null when there is
   * none for this line and a placeholder sound was played instead.
   */
  speak(text: string): number | null;
  /** Stops whatever is being spoken. */
  stopSpeech(): void;
}

const SPEAKER = 'Quinn';
const NUDGE_AFTER = 42;

/** How long a caption stays up when there is no recording to time it by. */
const readingTime = (text: string): number => {
  const words = text.split(/\s+/).length;
  return Math.min(8, Math.max(2.4, 1.3 + words * 0.36));
};

/** With a recording: as long as the voice, but never so short that the caption cannot be read. */
const spokenTime = (text: string, recorded: number): number => {
  const words = text.split(/\s+/).length;
  return Math.max(recorded + 0.25, 1.1 + words * 0.2);
};

/**
 * The scripted companion: decides when Quinn speaks, using only lines from the quest
 * manifest and only the actions the CompanionGateway allows. It is a director, not a brain.
 * A live voice agent could later sit beside it and use the same gateway.
 *
 * Quinn's manner, encoded here: brief, comfortable with silence, offers one gentle nudge
 * and otherwise waits to be asked, and stays out of the way entirely when told to.
 */
export class ScriptedQuinn {
  private queue: string[] = [];
  private remaining = 0;
  private gap = 0;
  private thinking = 0;
  private pendingAfterThought: (() => void) | null = null;
  private idleTime = 0;
  private nudged = false;
  private delayed: { at: number; run: () => void }[] = [];
  private clock = 0;
  private saidGateway = new Set<string>();
  private leadTimer = 0;

  constructor(
    private bus: EventBus<WorldEvents>,
    private quest: QuestRuntime,
    private gateway: CompanionGateway,
    private body: Quinn,
    private voice: Voice,
  ) {
    bus.on('quest:state', (e) => this.onQuestState(e.to, e.via));
    bus.on('companion:call', () => this.onCalled());
    bus.on('companion:cue', (cue) => this.onCue(cue.key, cue.station));
    bus.on('zone', (z) => this.onZone(z.id));
  }

  /** True while Quinn is speaking or about to. */
  get busy(): boolean {
    return this.remaining > 0 || this.queue.length > 0 || this.thinking > 0;
  }

  get quiet(): boolean {
    return this.gateway.isDismissed;
  }

  /** Quinn arrives. What is said, and when, is cued by the quest. */
  greet(): void {
    this.body.appear();
  }

  /** The quest asks for scripted lines, optionally delivered from a fixed spot in the world. */
  private onCue(key: string, station?: { x: number; y: number; z: number } | null): void {
    if (station) {
      this.body.stayAt = this.body.stayAt ?? this.body.group.position.clone();
      this.body.stayAt.set(station.x, station.y, station.z);
    } else if (station === null) {
      this.body.stayAt = null;
    }
    this.say(key);
  }

  reset(): void {
    this.silence();
    this.delayed = [];
    this.idleTime = 0;
    this.nudged = false;
    this.saidGateway.clear();
    this.body.leadTarget = null;
    this.body.stayAt = null;
    this.body.vanish();
  }

  /** Queues the lines stored under `key` in the quest manifest. */
  say(key: string, opts: { unprompted?: boolean } = {}): void {
    const lines = this.quest.manifest.lines[key];
    if (!lines) return;
    if (opts.unprompted !== false && this.quiet && key !== 'dismissed') return;
    this.queue.push(...lines);
  }

  private sayText(text: string): void {
    this.queue.push(text);
  }

  /** Stops speaking immediately. */
  silence(): void {
    this.queue = [];
    this.remaining = 0;
    this.thinking = 0;
    this.pendingAfterThought = null;
    this.voice.stopSpeech();
    this.bus.emit('caption', null);
    this.syncBodyState();
  }

  /** Quinn points somewhere for a while, then returns to the player's side. */
  lead(target: { x: number; y: number; z: number } | null): void {
    if (target) {
      this.body.leadTarget = this.body.leadTarget ?? this.body.group.position.clone();
      this.body.leadTarget.set(target.x, target.y, target.z);
      this.leadTimer = 16;
    } else {
      this.body.leadTarget = null;
      this.leadTimer = 0;
    }
  }

  setQuiet(quiet: boolean): void {
    if (quiet) {
      this.silence();
      this.delayed = [];
      this.lead(null);
      this.say('dismissed');
    } else {
      this.say('recalled');
    }
    this.syncBodyState();
  }

  private after(seconds: number, run: () => void): void {
    this.delayed.push({ at: this.clock + seconds, run });
  }

  private onQuestState(to: string, via: string): void {
    this.idleTime = 0;
    this.nudged = false;
    this.lead(null);
    switch (via) {
      case 'enter-city':
        // Say nothing while the world arrives, and come back to the player's side.
        this.silence();
        this.delayed = [];
        this.body.stayAt = null;
        break;
      case 'loaded':
        this.after(0.6, () => this.say('loaded'));
        break;
      case 'take-thread':
        this.silence();
        this.after(0.9, () => this.say('took'));
        break;
      case 'drop-thread':
        this.silence();
        this.say('dropped');
        break;
      case 'connect-thread':
        // Say nothing. Let the city speak first.
        this.silence();
        this.delayed = [];
        this.after(6.4, () => this.say('connected'));
        break;
      case 'awakened':
        this.after(1.5, () => this.say('reflect'));
        break;
      case 'replay':
      case 'release-thread':
        this.silence();
        this.delayed = [];
        break;
      case 'quieted':
        this.after(1.2, () => this.say('released'));
        break;
    }
    void to;
  }

  private onCalled(): void {
    if (this.quiet) {
      this.gateway.recallCompanion();
      return;
    }
    // Calling while Quinn is mid-sentence means "yes, yes, get to it".
    this.silence();
    this.thinking = 0.55;
    this.pendingAfterThought = () => {
      const result = this.gateway.offerHint();
      if (result.ok) this.sayText(result.data.text);
      else this.say('nothing-to-add');
    };
    this.idleTime = 0;
    this.syncBodyState();
  }

  private onZone(id: string): void {
    if (id !== 'gateway') return;
    const key = this.quest.state === 'awake' ? 'gateway-awake' : 'gateway-dormant';
    if (this.saidGateway.has(key) || this.busy) return;
    if (this.quest.state !== 'awake' && this.quest.state !== 'exploring') return;
    this.saidGateway.add(key);
    this.say(key);
  }

  private syncBodyState(): void {
    if (this.thinking > 0) this.body.state = 'thinking';
    else if (this.remaining > 0) this.body.state = 'speaking';
    else this.body.state = this.quiet ? 'quiet' : 'idle';
  }

  update(dt: number): void {
    this.clock += dt;

    if (this.delayed.length) {
      const due = this.delayed.filter((d) => d.at <= this.clock);
      this.delayed = this.delayed.filter((d) => d.at > this.clock);
      for (const d of due) d.run();
    }

    if (this.thinking > 0) {
      this.thinking -= dt;
      if (this.thinking <= 0) {
        this.thinking = 0;
        const run = this.pendingAfterThought;
        this.pendingAfterThought = null;
        run?.();
      }
    }

    if (this.remaining > 0) {
      this.remaining -= dt;
      if (this.remaining <= 0) {
        this.remaining = 0;
        this.gap = this.queue.length ? 0.3 : 0;
        if (!this.queue.length) this.bus.emit('caption', null);
      }
    } else if (this.gap > 0) {
      this.gap -= dt;
    } else if (this.queue.length && this.thinking <= 0) {
      const text = this.queue.shift()!;
      this.bus.emit('caption', { speaker: SPEAKER, text });
      const recorded = this.voice.speak(text);
      this.remaining = recorded === null ? readingTime(text) : spokenTime(text, recorded);
    }

    if (this.leadTimer > 0) {
      this.leadTimer -= dt;
      if (this.leadTimer <= 0) this.body.leadTarget = null;
    }

    // One unprompted nudge if the player seems stuck; after that, Quinn waits to be asked.
    const stuckState = this.quest.state === 'exploring' || this.quest.state === 'carrying';
    if (stuckState && !this.quiet && !this.busy) {
      this.idleTime += dt;
      if (!this.nudged && this.idleTime > NUDGE_AFTER && this.quest.hintsDelivered === 0) {
        this.nudged = true;
        const result = this.gateway.offerHint(1);
        if (result.ok) this.sayText(result.data.text);
      }
    }

    this.syncBodyState();
  }
}
