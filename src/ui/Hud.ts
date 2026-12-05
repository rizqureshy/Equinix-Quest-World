import type { Settings } from '../core/Settings';

export interface HudHandlers {
  onEnter(): void;
  /** Enter, and go straight back to the quest that was left part-way through. */
  onContinue(): void;
  /** Enter the guided demo: the Invisible City, with the walking done. */
  onDemo(): void;
  /** Enter the tour of what this place can do. */
  onTour(): void;
  /** Enter and go straight to the practice room. */
  onPractice(): void;
  /** The player pressed the pill that says what the interact key would do. */
  onUse(): void;
  onResume(): void;
  onLeave(): void;
  onMenu(): void;
  /** The player pressed the control that steps through the heights of the view. */
  onView(): void;
  onAction(id: string): void;
  /** Supplies the current action list whenever the panel is opened or refreshed. */
  listActions(): ({ id: string; label: string } | 'divider')[];
  /** The player asked Quinn for something, by typing it or choosing a suggestion. */
  onAsk(text: string, via: 'typed' | 'chosen'): void;
  /** What the player might ask for right now. */
  suggestions(): string[];
  /** The player pressed the microphone control. */
  onMic(): void;
  /** The ask line was opened or closed. */
  onAskOpen(open: boolean): void;
}

/** A beat of the story, as the title card shows it. */
export interface BeatView {
  kind: 'chapter' | 'thought' | 'ending';
  label: string;
  title: string;
  line: string | null;
  /** Seconds to wait before it appears. */
  delay?: number;
  /** Discard anything still waiting: a story is starting over. */
  fresh?: boolean;
  /** Not a card: a chapter turning mid-story, said small and out of the way. */
  quiet?: boolean;
}

/** How long each kind of beat stays up, in seconds. Long enough to read twice. */
const BEAT_HOLD: Record<BeatView['kind'], number> = { chapter: 4.6, thought: 5.4, ending: 7 };
/** A chapter turning mid-story is only a small line, and a short one. */
const QUIET_HOLD = 2.8;

const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing interface element #${id}`);
  return node as T;
};

/**
 * The thin HTML layer over the world: title, captions, a contextual prompt, the line for
 * asking Quinn, a non-spatial action list and the pause menu. Ordinary accessible controls,
 * deliberately few of them, and nothing that stays on screen without a reason.
 */
export class Hud {
  private veil = el<HTMLDivElement>('veil');
  private hud = el<HTMLDivElement>('hud');
  private title = el<HTMLDivElement>('title');
  private menu = el<HTMLDivElement>('menu');
  private captions = el<HTMLDivElement>('captions');
  private captionSpeaker = this.captions.querySelector<HTMLElement>('.speaker')!;
  private captionText = this.captions.querySelector<HTMLElement>('.text')!;
  private prompt = el<HTMLParagraphElement>('prompt');
  private coach = el<HTMLParagraphElement>('coach');
  private heard = el<HTMLParagraphElement>('heard');
  private actionsPanel = el<HTMLElement>('actions-panel');
  private actionsList = el<HTMLUListElement>('actions-list');
  private btnActions = el<HTMLButtonElement>('btn-actions');
  private btnSound = el<HTMLButtonElement>('btn-sound');
  private btnView = el<HTMLButtonElement>('btn-view');
  private viewLabel = '';
  private btnAsk = el<HTMLButtonElement>('btn-ask');
  private ask = el<HTMLFormElement>('ask');
  private askInput = el<HTMLInputElement>('ask-input');
  private askPlaceholder = 'Ask Quinn for something';
  private askSuggestions = el<HTMLDivElement>('ask-suggestions');
  private btnMic = el<HTMLButtonElement>('btn-mic');
  private micLabel = this.btnMic.querySelector<HTMLElement>('.mic-label')!;
  private consent = el<HTMLDivElement>('voice-consent');
  private beat = el<HTMLDivElement>('beat');
  private beatLabel = this.beat.querySelector<HTMLElement>('.beat-label')!;
  private beatTitle = this.beat.querySelector<HTMLElement>('.beat-title')!;
  private beatLine = this.beat.querySelector<HTMLElement>('.beat-line')!;
  private beatQueue: { beat: BeatView; onShown: (() => void) | null; wait: number }[] = [];
  private beatPhase: 'idle' | 'up' | 'gap' = 'idle';
  private beatLeft = 0;
  private crowdCheck = 0;
  private beatKind: BeatView['kind'] | null = null;
  private promptText: string | null = null;
  private coachText: string | null = null;
  private heardTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    settings: Settings,
    private handlers: HudHandlers,
    private focusWorld: () => void,
    /** Whether this browser can take spoken requests at all. */
    speechSupported: boolean,
  ) {
    // The title card and the side sheet keep clear of the top row and the bottom stack,
    // whatever height those have grown to, so the page is told where their edges are.
    const top = el<HTMLDivElement>('top');
    const dock = el<HTMLDivElement>('dock');
    const measure = (): void => {
      this.hud.style.setProperty('--top-edge', `${top.offsetTop + top.offsetHeight}px`);
      this.hud.style.setProperty('--dock-h', `${dock.offsetHeight}px`);
    };
    if (typeof ResizeObserver !== 'undefined') {
      const watch = new ResizeObserver(measure);
      watch.observe(top);
      watch.observe(dock);
    }

    // Title
    const optSound = el<HTMLInputElement>('opt-sound');
    const optMotion = el<HTMLInputElement>('opt-motion');
    optSound.checked = !settings.get('muted');
    optMotion.checked = settings.get('reducedMotion');
    optSound.addEventListener('change', () => settings.set('muted', !optSound.checked));
    optMotion.addEventListener('change', () => settings.set('reducedMotion', optMotion.checked));
    el<HTMLButtonElement>('btn-enter').addEventListener('click', () => handlers.onEnter());
    el<HTMLButtonElement>('btn-continue').addEventListener('click', () => handlers.onContinue());
    el<HTMLButtonElement>('btn-demo').addEventListener('click', () => handlers.onDemo());
    el<HTMLButtonElement>('btn-tour').addEventListener('click', () => handlers.onTour());
    el<HTMLButtonElement>('btn-practice').addEventListener('click', () => handlers.onPractice());

    // Top bar
    this.btnView.addEventListener('click', () => {
      handlers.onView();
      focusWorld();
    });
    this.btnSound.addEventListener('click', () => settings.set('muted', !settings.get('muted')));
    this.btnActions.addEventListener('click', () => this.toggleActions());
    el<HTMLButtonElement>('btn-menu').addEventListener('click', () => handlers.onMenu());
    this.actionsPanel.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.toggleActions(false);
        this.btnActions.focus();
      }
    });

    // Asking Quinn
    this.btnAsk.addEventListener('click', () => this.openAsk());
    this.ask.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.askInput.value.trim();
      if (!text) return;
      this.closeAsk();
      handlers.onAsk(text, 'typed');
    });
    this.ask.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        this.closeAsk();
      }
    });
    this.btnMic.hidden = !speechSupported;
    this.btnMic.addEventListener('click', () => handlers.onMic());
    el<HTMLButtonElement>('btn-voice-allow').addEventListener('click', () => {
      settings.set('voiceInput', true);
      this.showVoiceConsent(false);
      handlers.onMic();
    });
    el<HTMLButtonElement>('btn-voice-deny').addEventListener('click', () => {
      this.showVoiceConsent(false);
      this.askInput.focus();
    });

    // Menu
    const volume = el<HTMLInputElement>('set-volume');
    const sound = el<HTMLInputElement>('set-sound');
    const motion = el<HTMLInputElement>('set-motion');
    const large = el<HTMLInputElement>('set-captions');
    const autoView = el<HTMLInputElement>('set-autoview');
    autoView.addEventListener('change', () => settings.set('autoView', autoView.checked));
    const quiet = el<HTMLInputElement>('set-quiet');
    const voice = el<HTMLInputElement>('set-voice');
    el<HTMLElement>('row-voice').hidden = !speechSupported;
    el<HTMLElement>('voice-note').hidden = !speechSupported;
    volume.addEventListener('input', () => settings.set('volume', Number(volume.value) / 100));
    sound.addEventListener('change', () => settings.set('muted', !sound.checked));
    motion.addEventListener('change', () => settings.set('reducedMotion', motion.checked));
    large.addEventListener('change', () => settings.set('largeCaptions', large.checked));
    quiet.addEventListener('change', () => settings.set('quinnQuiet', quiet.checked));
    voice.addEventListener('change', () => settings.set('voiceInput', voice.checked));
    el<HTMLButtonElement>('btn-resume').addEventListener('click', () => handlers.onResume());
    el<HTMLButtonElement>('btn-leave').addEventListener('click', () => handlers.onLeave());

    const sync = (): void => {
      const muted = settings.get('muted');
      this.btnSound.textContent = muted ? 'Sound off' : 'Sound on';
      this.btnSound.setAttribute('aria-pressed', String(!muted));
      optSound.checked = sound.checked = !muted;
      optMotion.checked = motion.checked = settings.get('reducedMotion');
      volume.value = String(Math.round(settings.get('volume') * 100));
      large.checked = settings.get('largeCaptions');
      autoView.checked = settings.get('autoView');
      quiet.checked = settings.get('quinnQuiet');
      voice.checked = settings.get('voiceInput');
      this.captions.classList.toggle('large', settings.get('largeCaptions'));
    };
    settings.onChange(sync);
    sync();

    this.setCaption(null);
    this.prompt.classList.add('is-empty');
    this.coach.classList.add('is-empty');
    this.heard.classList.add('is-empty');
  }

  /** Fades the whole view to or from white. */
  fade(toWhite: boolean, ms: number): Promise<void> {
    this.veil.style.transitionDuration = `${ms}ms`;
    // Force a style flush so the new duration applies to this change.
    void this.veil.offsetWidth;
    this.veil.style.opacity = toWhite ? '1' : '0';
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  showTitle(): void {
    this.title.hidden = false;
    this.title.classList.remove('leaving');
    this.hud.hidden = true;
    this.toggleActions(false);
    this.closeAsk(false);
    this.closeConfirm();
    const resume = el<HTMLButtonElement>('btn-continue');
    (resume.hidden ? el<HTMLButtonElement>('btn-enter') : resume).focus();
  }

  /**
   * Offers to pick up a quest that was left part-way through, or withdraws the offer. With
   * the offer showing, starting from the beginning is the second choice, not the first.
   */
  offerContinue(label: string | null): void {
    const resume = el<HTMLButtonElement>('btn-continue');
    const enter = el<HTMLButtonElement>('btn-enter');
    resume.hidden = label === null;
    resume.textContent = label ?? '';
    enter.textContent = label === null ? 'Enter' : 'Start from the beginning';
    enter.classList.toggle('primary', label === null);
    if (!this.title.hidden) (label === null ? enter : resume).focus();
  }

  hideTitle(): void {
    this.title.classList.add('leaving');
    setTimeout(() => (this.title.hidden = true), 500);
    this.hud.hidden = false;
  }

  setCaption(caption: { speaker: string; text: string } | null): void {
    this.captions.classList.toggle('is-empty', caption === null);
    if (caption) {
      this.captionSpeaker.textContent = caption.speaker;
      this.captionText.textContent = caption.text;
    }
  }

  /** The contextual interaction prompt for whatever the player is attending to. */
  setPrompt(text: string | null): void {
    if (text === this.promptText) return;
    this.promptText = text;
    this.prompt.classList.toggle('is-empty', text === null);
    if (text !== null) {
      this.prompt.replaceChildren();
      const press = document.createElement('button');
      press.type = 'button';
      press.addEventListener('click', () => {
        this.handlers.onUse();
        this.focusWorld();
      });
      const glyph = document.createElement('span');
      glyph.className = 'glyph';
      glyph.setAttribute('aria-hidden', 'true');
      const key = document.createElement('kbd');
      key.textContent = 'E';
      const alt = document.createElement('span');
      alt.className = 'alt';
      alt.textContent = 'or click';
      press.append(glyph, key, ` ${text} `, alt);
      this.prompt.append(press);
    }
  }

  /** A short, temporary control tip. */
  /**
   * Shows a beat of the story as a title card for a few seconds. Beats wait their turn, so
   * two never overlap. The card takes no input and blocks nothing: it is only read.
   */
  showBeat(beat: BeatView, onShown?: () => void): void {
    if (beat.fresh) this.clearBeats();
    if (beat.kind === 'chapter') {
      // The story has moved on: a chapter still waiting to be announced is overtaken by the
      // next one, and one being announced makes way for it.
      this.beatQueue = this.beatQueue.filter((q) => q.beat.kind !== 'chapter');
      if (this.beatPhase === 'up' && this.beatKind === 'chapter') this.beatLeft = Math.min(this.beatLeft, 1.2);
    }
    this.beatQueue.push({ beat, onShown: onShown ?? null, wait: Math.max(0, beat.delay ?? 0) });
  }

  /**
   * Cards keep the world's time, not the clock's: they wait while the game is paused and
   * every delay runs from the moment its beat happened. While `watching` is true something
   * is moving that the player is meant to follow, and no card goes up over it.
   */
  updateBeats(dt: number, watching = false): void {
    for (const q of this.beatQueue) q.wait -= dt;
    if (this.beatPhase !== 'idle') {
      this.beatLeft -= dt;
      if (this.beatPhase === 'up') {
        // The sheet may open or grow while the card is up, so this is looked at again.
        this.crowdCheck -= dt;
        if (this.crowdCheck <= 0) this.checkCrowding();
      }
      if (this.beatLeft > 0) return;
      if (this.beatPhase === 'up') {
        this.beat.classList.add('is-empty');
        this.beatPhase = 'gap';
        // A breath between one card and the next.
        this.beatLeft = 0.7;
        return;
      }
      this.beatPhase = 'idle';
      this.checkCrowding();
    }
    const next = this.beatQueue[0];
    if (!next || next.wait > 0) return;
    if (watching && !next.beat.quiet) return;
    this.beatQueue.shift();
    const beat = next.beat;
    this.beatPhase = 'up';
    this.beatKind = beat.kind;
    this.beatLeft = beat.quiet ? QUIET_HOLD : BEAT_HOLD[beat.kind];
    this.beat.classList.toggle('is-quiet', beat.quiet === true);
    this.beat.dataset.kind = beat.kind;
    this.beatLabel.textContent = beat.label;
    this.beatTitle.textContent = beat.title;
    this.beatLine.textContent = beat.line ?? '';
    this.beatLine.hidden = !beat.line;
    this.beat.classList.remove('is-empty');
    this.checkCrowding();
    next.onShown?.();
  }

  /**
   * On a small screen a tall sheet and a title card want the same space. The card is only
   * up for a few seconds, so the sheet steps back for it and returns when it has gone.
   */
  private checkCrowding(): void {
    this.crowdCheck = 0.25;
    const side = document.getElementById('side');
    let crowded = false;
    if (side && this.beatPhase !== 'idle' && !this.beat.classList.contains('is-quiet')) {
      const a = this.beat.getBoundingClientRect();
      const b = side.getBoundingClientRect();
      crowded = b.height > 0 && a.left < b.right && a.right > b.left && a.top + 8 < b.bottom && a.bottom - 8 > b.top;
    }
    this.hud.classList.toggle('is-crowded', crowded);
  }

  /** The card on screen right now, for tests and diagnostics. */
  get currentBeat(): string | null {
    return this.beatPhase === 'up' ? this.beatTitle.textContent : null;
  }

  /** True while the beat on screen is a full card and not the small line. For tests. */
  get beatIsCard(): boolean {
    return this.beatPhase === 'up' && !this.beat.classList.contains('is-quiet');
  }

  /** Takes down the card and forgets any that were waiting. */
  clearBeats(): void {
    this.beatQueue.length = 0;
    this.beatPhase = 'idle';
    this.beatLeft = 0;
    this.beat.classList.add('is-empty');
    this.hud.classList.remove('is-crowded');
  }

  setCoach(text: string | null): void {
    if (text === this.coachText) return;
    this.coachText = text;
    this.coach.classList.toggle('is-empty', text === null);
    if (text !== null) this.coach.textContent = text;
  }

  /** Shows the player's own words back to them for a moment: what was asked, or what was heard. */
  setHeard(text: string | null, holdMs = 2800): void {
    if (this.heardTimer) clearTimeout(this.heardTimer);
    this.heardTimer = null;
    this.heard.classList.toggle('is-empty', !text);
    if (!text) return;
    this.heard.textContent = text;
    if (holdMs > 0) this.heardTimer = setTimeout(() => this.setHeard(null), holdMs);
  }

  // --- Asking Quinn ---------------------------------------------------------------

  get askOpen(): boolean {
    return !this.ask.hidden;
  }

  /** Says, on the control that changes it, where the world is being seen from. */
  setView(name: 'eye' | 'overview' | 'above'): void {
    const label = name === 'eye' ? 'View: eye level' : name === 'overview' ? 'View: overview' : 'View: from above';
    if (label === this.viewLabel) return;
    this.viewLabel = label;
    this.btnView.textContent = label;
  }

  /** What the request line invites, when it is not the usual "ask for something". */
  setAskPlaceholder(text: string | null): void {
    const next = text ?? 'Ask Quinn for something';
    if (next === this.askPlaceholder) return;
    this.askPlaceholder = next;
    this.askInput.placeholder = next;
    this.askInput.setAttribute('aria-label', next);
  }

  openAsk(): void {
    if (this.hud.hidden) return;
    this.toggleActions(false);
    this.ask.hidden = false;
    this.btnAsk.hidden = true;
    this.btnAsk.setAttribute('aria-expanded', 'true');
    this.askInput.value = '';
    this.refreshSuggestions();
    this.askInput.focus();
    this.handlers.onAskOpen(true);
  }

  closeAsk(returnFocus = true): void {
    if (this.ask.hidden) return;
    this.ask.hidden = true;
    this.btnAsk.hidden = false;
    this.btnAsk.setAttribute('aria-expanded', 'false');
    this.showVoiceConsent(false);
    if (returnFocus) this.focusWorld();
    this.handlers.onAskOpen(false);
  }

  refreshSuggestions(): void {
    if (this.ask.hidden) return;
    this.askSuggestions.replaceChildren();
    for (const text of this.handlers.suggestions()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = text;
      button.addEventListener('click', () => {
        this.closeAsk();
        this.handlers.onAsk(text, 'chosen');
      });
      this.askSuggestions.append(button);
    }
  }

  private confirmBox = el<HTMLDivElement>('confirm');
  private confirmYes: (() => void) | null = null;

  /**
   * Asks the player before something of theirs is thrown away. The world carries on behind
   * the question, and the safe answer has the focus: Enter or Escape keeps things as they are.
   */
  askConfirm(question: { title: string; body: string; yes: string; no: string }, onYes: () => void): void {
    el<HTMLParagraphElement>('confirm-title').textContent = question.title;
    el<HTMLParagraphElement>('confirm-body').textContent = question.body;
    const yes = el<HTMLButtonElement>('btn-confirm-yes');
    const no = el<HTMLButtonElement>('btn-confirm-no');
    yes.textContent = question.yes;
    no.textContent = question.no;
    if (!this.confirmWired) {
      this.confirmWired = true;
      yes.addEventListener('click', () => {
        const run = this.confirmYes;
        this.closeConfirm();
        run?.();
      });
      no.addEventListener('click', () => this.closeConfirm());
      this.confirmBox.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          this.closeConfirm();
        }
      });
    }
    this.confirmYes = onYes;
    this.confirmBox.hidden = false;
    no.focus();
  }

  private confirmWired = false;

  get confirmOpen(): boolean {
    return !this.confirmBox.hidden;
  }

  /** Puts the question away without doing anything. True if there was one. */
  closeConfirm(): boolean {
    if (this.confirmBox.hidden) return false;
    this.confirmBox.hidden = true;
    this.confirmYes = null;
    this.focusWorld();
    return true;
  }

  /** The disclosure shown before the microphone is ever used. */
  showVoiceConsent(show: boolean): void {
    this.consent.hidden = !show;
    if (show) el<HTMLButtonElement>('btn-voice-allow').focus();
  }

  /** The visible listening state, with the same control stopping it. */
  setListening(listening: boolean): void {
    this.btnMic.setAttribute('aria-pressed', String(listening));
    this.micLabel.textContent = listening ? 'Listening. Stop' : 'Speak';
    this.askInput.placeholder = listening ? 'Listening…' : this.askPlaceholder;
    if (listening) this.askInput.value = '';
  }

  /** Words heard so far, shown where typed words would be. */
  setPartial(text: string): void {
    this.askInput.value = text;
  }

  // --- The action list ---------------------------------------------------------------

  get actionsOpen(): boolean {
    return !this.actionsPanel.hidden;
  }

  toggleActions(open = this.actionsPanel.hidden): void {
    this.actionsPanel.hidden = !open;
    this.btnActions.setAttribute('aria-expanded', String(open));
    if (open) {
      this.closeAsk(false);
      this.refreshActions();
      this.actionsList.querySelector<HTMLButtonElement>('button')?.focus();
    }
  }

  /** Rebuilds the action list if it is showing (the available actions follow the quest state). */
  refreshActions(): void {
    this.refreshSuggestions();
    if (this.actionsPanel.hidden) return;
    const hadFocus = this.actionsPanel.contains(document.activeElement);
    this.actionsList.replaceChildren();
    for (const item of this.handlers.listActions()) {
      const li = document.createElement('li');
      if (item === 'divider') {
        li.className = 'divider';
        li.setAttribute('role', 'separator');
      } else {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = item.label;
        button.dataset.action = item.id;
        button.addEventListener('click', () => {
          this.toggleActions(false);
          this.focusWorld();
          this.handlers.onAction(item.id);
        });
        li.append(button);
      }
      this.actionsList.append(li);
    }
    if (hadFocus) this.actionsList.querySelector<HTMLButtonElement>('button')?.focus();
  }

  // --- The menu -----------------------------------------------------------------------

  get menuOpen(): boolean {
    return !this.menu.hidden;
  }

  openMenu(objective: string): void {
    el<HTMLParagraphElement>('menu-objective').textContent = objective;
    this.toggleActions(false);
    this.closeAsk(false);
    this.menu.hidden = false;
    el<HTMLButtonElement>('btn-resume').focus();
  }

  closeMenu(): void {
    this.menu.hidden = true;
  }
}
