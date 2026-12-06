import * as THREE from 'three';
import { AudioEngine } from './audio/AudioEngine';
import { CompanionGateway, type CompanionEffects } from './companion/CompanionGateway';
import { Quinn } from './companion/Quinn';
import { ScriptedQuinn } from './companion/ScriptedQuinn';
import { Engine, type QualitySetting } from './core/Engine';
import { EventBus, type WorldEvents } from './core/EventBus';
import { Input } from './core/Input';
import { InteractionSystem } from './core/Interaction';
import { PlayerController, VIEW_HEIGHTS } from './core/PlayerController';
import { QuestRuntime } from './core/QuestRuntime';
import { Settings, type StorageLike } from './core/Settings';
import { Story } from './core/Story';
import { Operator } from './operator/Operator';
import { SpeechInput } from './operator/SpeechInput';
import { Atrium, STOP_IDS, type StopId } from './programs/Atrium';
import { Colonnade } from './programs/Colonnade';
import { ProgramHost } from './programs/Program';
import { CityProgram } from './programs/city/CityProgram';
import { MeridianProgram } from './programs/meridian/MeridianProgram';
import { GenesisQuest } from './quests/000-genesis/GenesisQuest';
import { WALK_RADIUS, genesisManifest } from './quests/000-genesis/manifest';
import { InvisibleCityQuest, type QuestStatusView } from './quests/001-invisible-city/InvisibleCityQuest';
import { invisibleCityManifest } from './quests/001-invisible-city/manifest';
import { Hud } from './ui/Hud';
import { Overlay } from './ui/Overlay';
import { DEBRIEF_VIEW, StopPanel } from './ui/StopPanel';
import { AtriumTour, STOPS } from './tour/AtriumTour';
import { Run, RUN_PACE, runScript, type RunAct } from './tour/Run';
import { COMPANY, PLACE } from './brand';
import { GENERATED_VOICE, PROFILE } from './profile';
import { ACTIVITIES, ACTIVITY_WORDS, LearningRecord, REQUIRED } from './learning/LearningRecord';
import { ScormReporter, findApi } from './learning/Scorm';
import { endingWords } from './ui/PracticeView';
import { Canvas } from './world/Canvas';
import { PlayerMarker } from './world/PlayerMarker';
import { FOG_DENSITY } from './world/palette';
import { VisitStore, type SavedVisit } from './core/VisitStore';

type Phase = 'title' | 'transition' | 'playing' | 'paused';

function storage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function boot(): void {
  const params = new URLSearchParams(window.location.search);
  const qualityParam = params.get('quality');
  const quality: QualitySetting =
    qualityParam === 'high' || qualityParam === 'medium' || qualityParam === 'low' ? qualityParam : 'auto';

  const settings = new Settings(storage(), window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const bus = new EventBus<WorldEvents>();

  // --- The Canvas: an empty white world, and whatever is loaded into it ---------
  const engine = new Engine(document.getElementById('stage')!, quality);
  const world = new Canvas();
  engine.setScene(world.scene);
  world.attachEnvironment(engine.renderer);

  const city = new CityProgram();
  city.camera = engine.camera;
  const meridian = new MeridianProgram();
  const atrium = new Atrium();
  const host = new ProgramHost(world.scene, bus, [new Colonnade(), city, meridian, atrium]);

  const input = new Input(engine.canvas);
  const player = new PlayerController(engine.camera, input, host.obstacles, WALK_RADIUS);
  const marker = new PlayerMarker();
  world.scene.add(marker.group);
  const interactions = new InteractionSystem();
  const audio = new AudioEngine();
  audio.setVolume(settings.get('volume'));
  audio.setMuted(settings.get('muted'));
  // Quinn's recorded voice is a local file; it is fetched now and decoded when sound starts.
  // Without the generated voice, Quinn speaks in captions and the files are never asked for.
  if (GENERATED_VOICE) void audio.preloadVoice(`${import.meta.env.BASE_URL}assets/voice/`);

  // --- The quest, the companion and the operator ---------------------------------
  const runtime = new QuestRuntime(genesisManifest, bus);
  // The shape of each quest as a story: chapters, and the beats between them.
  const tale = new Story(runtime, bus);
  // One unfinished quest is remembered in this browser, so a reload does not lose the place.
  const visits = new VisitStore(storage());
  let visitDirty = false;
  let pendingVisit: SavedVisit | null = null;
  /** True for a visit entered as the guided demo. A demo keeps no place and clears none. */
  let demo = false;
  /** True for a visit entered as the tour of what this place can do. It keeps no place either. */
  let touring = false;
  /** A stop to open as soon as the Atrium has arrived: the way straight to the practice room. */
  let straightTo: StopId | null = null;
  /** The customer a link asked for (`?go=practice&customer=calder-architect`), used once. */
  let askedCustomer = params.get('customer');
  /** What this visit has done, one line each, for the Trail. Held in memory only. */
  // The company name above the title comes from the one brand setting; with none, the line goes.
  const eyebrow = document.querySelector<HTMLElement>('#title .eyebrow');
  if (eyebrow) {
    eyebrow.textContent = COMPANY;
    eyebrow.hidden = !COMPANY;
  }
  const trailLog: string[] = [];
  const trail = (line: string): void => {
    if (trailLog[trailLog.length - 1] !== line) trailLog.push(line);
    if (trailLog.length > 60) trailLog.shift();
  };
  /** Room kept at the bottom of the view for Quinn's captions and the request line, in pixels. */
  const CAPTION_ALLOWANCE = 13 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
  const probe = new THREE.Vector3();
  /** How far past an open stop the view turns when the sheet beside it takes part of the screen. */
  const FACE_PAST = (14 * Math.PI) / 180;
  let viewShift = 0;
  const quinn = new Quinn();
  world.scene.add(quinn.group);

  // Quest 000 is the home quest of the empty Canvas. Quest 001 is in force while its
  // program is loaded; everything that asks "the quest" something asks whichever that is.
  let quest: GenesisQuest;
  let story: InvisibleCityQuest;
  let director: ScriptedQuinn;
  const current = (): GenesisQuest | InvisibleCityQuest => (story.active ? story : quest);

  const effects: CompanionEffects = {
    highlight: (id) => current().highlight(id),
    showPath: (id) => {
      current().showPath(id);
      const at = current().entity(id);
      if (at) bus.emit('moment', { id: 'path', at });
    },
    lead: (id) => {
      const e = current().entity(id);
      if (e) director.lead(e);
    },
    replay: () => false,
    setDismissed: (dismissed) => settings.set('quinnQuiet', dismissed),
    focusedEntity: () => interactions.focused?.id ?? null,
    programs: () => host.list(),
    loadedProgram: () => host.loaded?.id ?? null,
    programBusy: () => host.busy,
    // Things arrive in front of wherever the player is standing and looking.
    loadProgram: (id) => void host.load(id, player.position, player.yaw),
    unloadProgram: () => void host.unload(),
    resetProgram: () => (story.active ? story.restart() : quest.clearThreads()),
    // Leaving or restarting a quest part-way through is the player's decision, asked for
    // on screen, however the request arrived and whatever words it happened to contain.
    confirmLoss: (change, proceed) => {
      if (!story.atStake) return false;
      const name = invisibleCityManifest.title.replace(/^The /, 'the ');
      const where = tale.chapter ? ` You are in chapter ${tale.chapter.index} of ${tale.chapter.total}.` : '';
      const question =
        change === 'reset'
          ? { title: `Start ${name} again?`, body: `${where} It would go back to the beginning.`.trim(), yes: 'Start again', no: 'Carry on' }
          : change === 'replace'
            ? { title: `Leave ${name}?`, body: `${where} Loading something else takes it away, and it starts from the beginning next time.`.trim(), yes: 'Leave it', no: 'Stay here' }
            : { title: `Clear ${name} away?`, body: `${where} It starts from the beginning next time.`.trim(), yes: 'Clear it away', no: 'Stay here' };
      hud.askConfirm(question, proceed);
      return true;
    },
    quest: {
      inspect: (id) => story.inspect(id),
      setLens: (on) => story.setLens(on),
      replayRoute: (mode) => story.sendPayment(mode === 'existing' ? 'existing' : undefined),
      previewConnection: (id) => story.previewConnection(id),
      awaitingReflection: () => story.awaitingReflection,
      reflect: (text) => story.reflect(text),
      stepBack: () => story.seeLikeSeller(),
    },
  };
  const gateway = new CompanionGateway(runtime, effects);
  if (settings.get('quinnQuiet')) gateway.dismissCompanion();
  director = new ScriptedQuinn(bus, runtime, gateway, quinn, audio);
  quest = new GenesisQuest(
    bus,
    runtime,
    world,
    host,
    city,
    player,
    interactions,
    () => director.busy,
    () => audio.voiceReady,
    (on) => (director.nudges = on),
    (id) => gateway.loadProgram(id).ok,
  );
  story = new InvisibleCityQuest(
    bus,
    runtime,
    world,
    host,
    meridian,
    player,
    interactions,
    (on) => (director.nudges = on),
    () => hud.openAsk(),
    (key, delay) => void tale.beat(key, delay),
  );
  const operator = new Operator(bus, gateway);
  const speech = new SpeechInput();

  // --- Interface --------------------------------------------------------------
  let phase: Phase = 'title';
  let simTime = 0;
  let playTime = 0;
  let coachStage = 0;
  let coachTimer = 0;
  let notice: { text: string; left: number } | null = null;
  let speechCancelled = false;

  const focusWorld = (): void => engine.canvas.focus({ preventScroll: true });

  /** The player asks Quinn for something, in words, by whatever route. */
  function request(text: string, via: 'typed' | 'spoken' | 'chosen'): void {
    // A new request answers an open question with "no": nothing is thrown away by moving on.
    hud.closeConfirm();
    hud.setHeard(text);
    bus.emit('request', { text, via });
  }

  const hud = new Hud(
    settings,
    {
      onEnter: () => void enter(null),
      onContinue: () => void enter(visits.load()),
      onDemo: () => void enter(null, true),
      onTour: () => void enter(null, false, true, true),
      onPractice: () => {
        straightTo = 'conversation';
        void enter(null, false, true);
      },
      onUse: () => use(),
      onResume: () => resume(),
      onLeave: () => void leave(),
      onMenu: () => togglePause(),
      onView: () => {
        if (phase !== 'playing') return;
        audio.play('ui');
        player.cycleView();
      },
      onAction: (id) => runAction(id),
      listActions: () => {
        const list: ({ id: string; label: string } | 'divider')[] = allActions().map((a) => ({ id: a.id, label: a.label }));
        if (list.length) list.push('divider');
        // The height of the view, for anyone who would rather not scroll or drag.
        const view = player.viewName;
        if (view !== 'eye') list.push({ id: 'view-eye', label: 'See it from eye level' });
        if (view !== 'overview') list.push({ id: 'view-overview', label: 'See it from higher up' });
        if (view !== 'above') list.push({ id: 'view-above', label: 'See it from above' });
        list.push('divider');
        if (gateway.isDismissed) {
          list.push({ id: 'quinn-recall', label: 'Call Quinn back' });
        } else {
          list.push({ id: 'quinn-hint', label: 'Ask Quinn for a hint' });
          list.push({ id: 'quinn-quiet', label: 'Ask Quinn to stay quiet' });
        }
        return list;
      },
      onAsk: (text, via) => {
        audio.play('ui');
        request(text, via);
      },
      suggestions: () => {
        const list = current().suggestions();
        // The tour can be asked for from anywhere that takes a request, except in the middle of an answer.
        if (!tour.active && !host.busy && !story.awaitingReflection && phase === 'playing') list.push('Show me what is possible');
        return list;
      },
      onMic: () => toggleListening(),
      onAskOpen: (open) => {
        if (!open && speech.listening) {
          speechCancelled = true;
          speech.cancel();
          director.setListening(false);
          hud.setListening(false);
        }
      },
    },
    focusWorld,
    speech.supported,
  );
  const overlay = new Overlay(document.getElementById('hud')!, {
    onCardClose: () => void story.closeCard(),
    onStoryToggle: (element) => story.toggleStoryElement(element),
    onStoryClose: () => story.dismissStoryCheck(),
    focusWorld,
  });

  /** The tour of the Atrium: six stops, each showing one thing this place can do. */
  const tour = new AtriumTour(bus, host, atrium, {
    enterSimulation: () => {
      // The same exercise as from the title, in its guided form.
      demo = true;
      story.setGuided(true);
      bus.emit('companion:cue', { key: 'load-invisible-city', delay: 0.1 });
      void host.load(meridian.id, player.position, player.yaw);
    },
    opened: (id) => {
      // Stops the Run flicks through are Quinn's doing, not the visitor's.
      if (run.active) return;
      trail(`Opened: ${STOPS[id].name}`);
      if (tour.visited.length === Object.keys(STOPS).length) learning.finish('tour');
    },
    face: (at) => {
      // The view turns to the stop that was chosen; it does not walk, and any input of the
      // visitor's own stops the turn. Where the sheet takes the right of the screen, the turn
      // goes a little past the stop, so that it stands in the open part of the picture.
      const dx = at.x - player.position.x;
      const dz = at.z - player.position.z;
      const past = window.innerWidth > 1000 ? Math.tan(FACE_PAST) : 0;
      player.guideTo({ x: player.position.x + dx - dz * past, z: player.position.z + dz + dx * past }, { standOff: 1e6, lookAtY: at.y });
    },
  });
  // --- The Run: Quinn drives, against a clock (src/tour/Run.ts) --------------------
  const hudEl = document.getElementById('hud')!;
  const runEl = document.getElementById('run')!;
  const runClock = runEl.querySelector<HTMLElement>('.run-time')!;
  const runLabel = runEl.querySelector<HTMLElement>('.run-label')!;
  const runWord = document.getElementById('run-word')!;
  const runPause = document.getElementById('run-pause') as HTMLButtonElement;
  /** How fast the view is turning, in radians a second. */
  let runPan = 0;
  let runSent = false;
  /** True once a Run has been watched to its end: the tour on offer afterwards is the slow one. */
  let runSeen = false;
  const inSheet = (selector: string): HTMLElement | null => document.querySelector<HTMLElement>(`#stop ${selector}`);
  // Each thing the Run does is something a visitor could do themselves: the same calls, sooner.
  const runActs: Record<RunAct, () => void> = {
    city: () => void host.load(meridian.id, player.position, player.yaw),
    send: () => {
      if (!runSent) story.inspect('meridian');
      runSent = true;
      story.sendPayment();
    },
    'look-out': () => void story.inspect('transit_a'),
    lens: () => void story.setLens(true),
    'next-door': () => {
      story.inspect('payments');
      story.inspect('cloud');
    },
    connect: () => void story.connect('payments'),
    seller: () => void story.seeLikeSeller(),
    atrium: () => void host.load(atrium.id, player.position, player.yaw),
    practice: () => void tour.show('conversation'),
    pick: () => {
      if (!inSheet('.practice-summary')) inSheet('.talk-choices button')?.click();
    },
    debrief: () => openDebrief(),
    offering: () => {
      const next = inSheet('.debrief-part details:not([open]) summary');
      next?.click();
      next?.scrollIntoView({ block: 'nearest' });
    },
    'stop-film': () => {
      closeDebrief();
      tour.show('film');
    },
    'stop-library': () => void tour.show('library'),
    'stop-window': () => void tour.show('window'),
    'stop-trail': () => void tour.show('trail'),
    close: () => {
      closeDebrief();
      tour.close();
      // Turn back to face all six at once.
      const middle = STOP_IDS.reduce((sum, id) => sum.add(atrium.anchor(id)), new THREE.Vector3()).divideScalar(STOP_IDS.length);
      player.guideTo({ x: middle.x, z: middle.z }, { standOff: 1e6, lookAtY: middle.y });
    },
  };
  const run = new Run({
    act: (act) => runActs[act](),
    // The visitor chose the tour, so Quinn speaks even if told to stay quiet elsewhere.
    say: (key) => bus.emit('companion:cue', { key, interrupt: true, prompted: true }),
    word: (text) => {
      runWord.textContent = text;
      runWord.classList.remove('is-on');
      void runWord.offsetWidth;
      runWord.classList.add('is-on');
    },
    lift: (height) => player.suggestLift(height, true),
    pan: (rate) => (runPan = rate),
    done: () => endRun(false),
  });
  const showRunClock = (): void => {
    const last = run.remaining <= 10;
    runClock.textContent = run.clock;
    runLabel.textContent = last ? 'seconds left' : 'until the call';
    runClock.parentElement!.classList.toggle('is-last', last);
  };
  function startRun(): void {
    runSent = false;
    runPan = 0;
    input.setEnabled(false);
    hudEl.classList.add('is-run');
    runEl.hidden = false;
    runEl.toggleAttribute('data-still', settings.get('reducedMotion'));
    runPause.textContent = 'Pause';
    runPause.setAttribute('aria-pressed', 'false');
    quest.skipOpening();
    tale.begin(0, false);
    story.setGuided(false);
    run.start(runScript(Boolean(COMPANY)));
    showRunClock();
  }
  /** The Run is over, or was left. Either way the visitor ends in the Atrium, free to look round. */
  function endRun(skipped: boolean): void {
    run.stop();
    runPan = 0;
    director.only = null;
    hudEl.classList.remove('is-run');
    runEl.hidden = true;
    runWord.classList.remove('is-on');
    runWord.textContent = '';
    closeDebrief();
    player.cancelGuide();
    if (host.loaded === atrium) {
      tour.close();
      tour.forget();
    } else {
      // Left part-way through: what was arriving goes at once, and the Atrium comes as usual.
      host.reset();
      story.reset();
      void host.load(atrium.id, player.position, player.yaw);
    }
    player.suggestLift(0, true);
    if (skipped) bus.emit('companion:cue', { key: '', interrupt: true });
    else runSeen = true;
    input.setEnabled(true);
    focusWorld();
    bus.emit('quest:changed', {});
  }
  function pauseRun(): void {
    if (!run.active) return;
    run.paused = !run.paused;
    runPause.textContent = run.paused ? 'Go on' : 'Pause';
    runPause.setAttribute('aria-pressed', String(run.paused));
  }
  runPause.addEventListener('click', pauseRun);
  document.getElementById('run-skip')!.addEventListener('click', () => endRun(true));
  window.addEventListener('keydown', (e) => {
    // Space holds the Run and lets it go, unless a button has the key.
    if (run.active && e.code === 'Space' && !(document.activeElement instanceof HTMLButtonElement)) {
      e.preventDefault();
      pauseRun();
    }
  });

  const stopPanel = new StopPanel(document.getElementById('side')!, {
    onClose: () => void (closeDebrief() || tour.close()),
    onEnterSimulation: () => void tour.enterSimulation(),
    onDebrief: () => openDebrief(),
    trail: () => [...trailLog],
    progress: () => {
      const state = learning.state;
      return {
        complete: state.complete,
        reported: reporter?.connected ?? false,
        parts: ACTIVITIES.map((a) => ({ label: ACTIVITY_WORDS[a], done: state.done.includes(a), required: REQUIRED.includes(a) })),
      };
    },
    practice: {
      started: () => {},
      finished: (scenario, summary) => {
        // A conversation the Run played is a demonstration, not the visitor's practice.
        if (run.active) return;
        // What it touched is noted; what was said is not.
        trail(`Practised: ${scenario.title}. ${endingWords(summary)} Touched ${summary.covered.length} of 5.`);
        learning.practised(summary.covered);
      },
    },
    practiceScenario: () => {
      const asked = askedCustomer;
      askedCustomer = null;
      return asked;
    },
    focusWorld,
  });
  /**
   * What the learner has done, as facts. It is reported to a learning system only if one
   * launched this page; on an ordinary visit it goes nowhere.
   */
  const learning = new LearningRecord();
  const lms = findApi(window);
  const reporter = lms ? new ScormReporter(lms, learning) : null;
  if (reporter?.connected) {
    // Said plainly before anything starts, so nobody is recorded without knowing.
    const note = document.getElementById('lms-note');
    if (note) note.hidden = false;
    window.addEventListener('pagehide', () => reporter.finish());
  }
  /** The debrief: what the simulation showed, beside the real portfolio. Open over anything. */
  let debriefOpen = false;
  let debriefRead = false;
  function openDebrief(): void {
    if (!COMPANY || debriefOpen) return;
    tour.close();
    story.closeCard();
    debriefOpen = true;
    // Shown in passing by the Run, it has not been read.
    if (!run.active) {
      debriefRead = true;
      trail('Read: the debrief');
      learning.finish('debrief');
    }
    bus.emit('quest:changed', {});
  }
  function closeDebrief(): boolean {
    if (!debriefOpen) return false;
    debriefOpen = false;
    bus.emit('quest:changed', {});
    return true;
  }
  /** Once the Invisible City is finished, the next step on offer is to read what it mapped to. */
  const debriefOffer = (): { prompt: string; run(): void } | null =>
    COMPANY && !debriefRead && !debriefOpen && story.active && runtime.state === 'complete' && !host.busy ? { prompt: 'Read the debrief', run: openDebrief } : null;
  /** What "everything that can be done right now" is, wherever the visitor is. */
  const allActions = (): { id: string; label: string; run(): void }[] => {
    const list = tour.active ? tour.actions() : current().actions();
    if (COMPANY && !debriefOpen && ((story.active && runtime.state === 'complete') || tour.active)) list.push({ id: 'debrief', label: 'Read the debrief', run: openDebrief });
    return list;
  };

  function runAction(id: string): void {
    audio.play('ui');
    if (id === 'quinn-hint') bus.emit('companion:call', {});
    else if (id === 'quinn-quiet') gateway.dismissCompanion();
    else if (id === 'quinn-recall') gateway.recallCompanion();
    else if (id === 'view-eye') player.chooseLift(VIEW_HEIGHTS.eye);
    else if (id === 'view-overview') player.chooseLift(VIEW_HEIGHTS.overview);
    else if (id === 'view-above') player.chooseLift(VIEW_HEIGHTS.above);
    else allActions().find((a) => a.id === id)?.run();
  }

  /**
   * Spoken requests. The microphone is used only after the player presses the control, only
   * after they have agreed to the disclosure, and it stops as soon as one request is heard.
   */
  function toggleListening(): void {
    if (phase !== 'playing') return;
    if (speech.listening) {
      speech.stop();
      return;
    }
    if (!speech.supported) {
      notice = { text: 'Speaking is not available in this browser. Press T to type instead.', left: 5 };
      return;
    }
    if (!hud.askOpen) hud.openAsk();
    if (!settings.get('voiceInput')) {
      hud.showVoiceConsent(true);
      return;
    }
    speechCancelled = false;
    const started = speech.start({
      onPartial: (text) => hud.setPartial(text),
      onFinal: (text) => {
        hud.closeAsk();
        request(text, 'spoken');
      },
      onEnd: (error) => {
        director.setListening(false);
        hud.setListening(false);
        if (!error || speechCancelled || error === 'aborted') return;
        if (error === 'not-allowed' || error === 'service-not-allowed') {
          notice = { text: 'The microphone is blocked for this page. You can still type what you want.', left: 6 };
        } else {
          bus.emit('companion:cue', { key: 'op-unheard', interrupt: true, prompted: true });
        }
      },
    });
    if (started) {
      director.setListening(true);
      hud.setListening(true);
      audio.play('listen');
    }
  }

  async function enter(back: SavedVisit | null, guided = false, tourFirst = false, fast = false): Promise<void> {
    if (phase !== 'title') return;
    phase = 'transition';
    demo = guided;
    touring = tourFirst;
    story.setGuided(guided);
    // Starting from the beginning is a choice: the place that was kept is let go.
    if (!back && !guided && !tourFirst) visits.clear();
    hud.offerContinue(null);
    audio.start();
    audio.setVolume(settings.get('volume'));
    audio.setMuted(settings.get('muted'));
    hud.hideTitle();
    await hud.fade(true, 600);

    const entry = genesisManifest.entryPoint;
    player.place(entry.x, entry.z, (entry.facingDeg * Math.PI) / 180, 0);
    player.liftIsSuggested = true;
    player.snapLift(0);
    playTime = 0;
    // The demo needs no lesson in walking: only the quest's own tips are shown.
    coachStage = guided || tourFirst ? 2 : 0;
    coachTimer = 0;
    notice = null;
    phase = 'playing';
    input.setEnabled(true);
    focusWorld();
    audio.play('arrive');
    // For the length of the Run, Quinn says the Run's lines and no others.
    if (fast) director.only = (key) => key.startsWith('run-');
    director.greet();
    if (back && back.quest === invisibleCityManifest.id && story.resumeWhenReady(back.data)) {
      // Straight back to where they were: no opening, and the city arrives as it did before.
      pendingVisit = back;
      quest.skipOpening();
      tale.begin(0, false);
      void host.load(meridian.id, player.position, player.yaw);
    } else if (fast) {
      startRun();
    } else if (guided || tourFirst) {
      // Straight to the Invisible City or the Atrium, as if Quinn had already been asked for it.
      quest.skipOpening();
      tale.begin(0, false);
      void host.load(guided ? meridian.id : atrium.id, player.position, player.yaw);
    } else {
      tale.begin(2.2);
    }
    // No camera movement: the white simply becomes a place.
    void hud.fade(false, settings.get('reducedMotion') ? 500 : 1400);
  }

  function togglePause(): void {
    if (phase === 'playing') {
      phase = 'paused';
      input.setEnabled(false);
      hud.openMenu(runtime.def.objective);
    } else if (phase === 'paused') {
      resume();
    }
  }

  function resume(): void {
    if (phase !== 'paused') return;
    hud.closeMenu();
    phase = 'playing';
    input.setEnabled(true);
    focusWorld();
  }

  async function leave(): Promise<void> {
    if (phase !== 'paused') return;
    phase = 'transition';
    hud.closeMenu();
    await hud.fade(true, 500);
    // Nothing about this visit is kept: the Canvas returns to white.
    director.reset();
    runtime.reset();
    tale.reset();
    hud.clearBeats();
    beatLog.length = 0;
    story.reset();
    quest.reset();
    interactions.clearFocus();
    player.cancelGuide();
    hud.setCaption(null);
    hud.setPrompt(null);
    hud.setCoach(null);
    hud.setHeard(null);
    phase = 'title';
    // Leaving from the menu is deliberate: the place in an unfinished quest goes too.
    if (!demo && !touring) visits.clear();
    demo = false;
    touring = false;
    straightTo = null;
    runSeen = false;
    story.setGuided(false);
    tour.reset();
    debriefOpen = false;
    debriefRead = false;
    stopPanel.update(null);
    trailLog.length = 0;
    pendingVisit = null;
    hud.offerContinue(null);
    hud.showTitle();
    void hud.fade(false, 600);
  }

  /** The quest's quiet line of status, with where the story has got to. */
  function questStatus(): QuestStatusView | null {
    const status = story.status();
    if (!status) return null;
    const chapter = tale.chapter;
    status.chapter = chapter ? `Chapter ${chapter.index} of ${chapter.total} · ${chapter.title}` : null;
    return status;
  }

  /** At a post, use it. Otherwise take up whatever the open card or Quinn is offering. */
  function use(): void {
    if (phase !== 'playing') return;
    if (tour.active) {
      tour.offer()?.run();
      return;
    }
    if (demo && story.active) {
      const offered = debriefOffer() ?? story.offer();
      if (offered) {
        offered.run();
        return;
      }
    }
    if (!interactions.interact()) (debriefOffer() ?? story.offer())?.run();
  }

  // --- Input ------------------------------------------------------------------
  input.onAction((action) => {
    if (action === 'menu' && run.active) {
      // Escape always gets out of the Run.
      endRun(true);
      return;
    }
    if (action === 'menu') {
      if (hud.closeConfirm()) return;
      if (hud.actionsOpen) hud.toggleActions(false);
      else if (hud.askOpen) hud.closeAsk();
      else if (phase === 'playing' && (story.closeCard() || closeDebrief() || tour.close())) audio.play('ui');
      else togglePause();
      return;
    }
    if (phase !== 'playing') return;
    if (action === 'interact') use();
    else if (action === 'lens') {
      if (story.active && !story.toggleLens()) notice = { text: 'Quinn has not offered the Lens yet.', left: 4 };
    } else if (action === 'view') {
      audio.play('ui');
      player.cycleView();
    } else if (action === 'rise') player.stepLift(1);
    else if (action === 'lower') player.stepLift(-1);
    else if (action === 'companion') bus.emit('companion:call', {});
    else if (action === 'guide') current().guideToPrimary();
    else if (action === 'mute') settings.set('muted', !settings.get('muted'));
    else if (action === 'ask') hud.openAsk();
    else if (action === 'voice') toggleListening();
  });

  const ndc = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  input.onClick((x, y) => {
    if (phase !== 'playing') return;
    if (hud.askOpen) hud.closeAsk();
    const rect = engine.canvas.getBoundingClientRect();
    ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, engine.camera);
    if (tour.active) {
      // In the Atrium a click on a stop opens it. Nobody has to walk over.
      const stop = tour.pick(raycaster.ray.origin, raycaster.ray.direction);
      if (stop) tour.show(stop);
      return;
    }
    const id = current().pick(raycaster.ray.origin, raycaster.ray.direction);
    if (!id) return;
    // In the demo a click looks at the thing at once.
    if (demo && story.active && story.clicked(id)) return;
    // Click something within reach to use it; click something far away to walk to it.
    if (interactions.focused?.id === id) interactions.interact();
    else current().guideTo(id);
  });

  // --- Wiring between systems ---------------------------------------------------
  bus.on('caption', (c) => hud.setCaption(c));
  // Everything that happens in the world is heard from where it happens.
  bus.on('moment', (m) => audio.play(m.id, m.at));
  // A beat of the story is seen and heard at the same instant.
  const beatLog: string[] = [];
  bus.on('story:beat', (b) => {
    // The Run passes through places too fast for their title cards, and keeps no trail.
    if (run.active) return;
    beatLog.push(`${b.kind}: ${b.title}`);
    // The Trail: what was reached and what was realized. No words of the visitor's are in it.
    if (b.kind === 'thought') trail(`Realized: "${b.title}"`);
    else if (b.kind === 'ending') {
      trail(`Finished: ${b.label}`);
      // The ending card of Quest 001 is the simulation finished, by either route.
      if (story.active) learning.finish('invisible-city');
    }
    else if (b.label !== PLACE) trail(`${b.label}: ${b.title}`);
    hud.showBeat(b, () => audio.play(b.kind === 'thought' ? 'realize' : b.kind));
  });
  bus.on('quest:changed', () => (visitDirty = true));
  bus.on('quest:state', (e) => {
    visitDirty = true;
    hud.refreshActions();
    // The story has moments that are better seen from further back. A player who has chosen
    // their own height is left where they are.
    if (!settings.get('autoView')) return;
    if (story.active && e.to === 'seller') player.suggestLift(0.8);
    else if (story.active && e.to === 'loaded') player.suggestLift(meridian.viewHeight);
    else if (!story.active && e.to === 'awake') player.suggestLift(0.46);
  });
  bus.on('program', (e) => {
    visitDirty = true;
    hud.refreshActions();
    // The view rises to take in what is arriving, and comes back down when it has gone.
    if (!settings.get('autoView')) return;
    if (e.phase === 'loading') player.suggestLift(host.loaded?.viewHeight ?? 0, true);
    else if (e.phase === 'gone' && host.phase === 'empty') player.suggestLift(0, true);
  });
  // What is being taken away takes its unfinished story with it.
  bus.on('program', (e) => {
    if (e.phase === 'unloading') {
      hud.clearBeats();
      debriefOpen = false;
    }
  });
  bus.on('quest:changed', () => {
    hud.refreshActions();
    hud.refreshSuggestions();
  });

  settings.onChange((data, changed) => {
    if (changed === 'volume') audio.setVolume(data.volume);
    if (changed === 'muted') audio.setMuted(data.muted);
    if (changed === 'quinnQuiet') {
      if (gateway.isDismissed !== data.quinnQuiet) {
        if (data.quinnQuiet) gateway.dismissCompanion();
        else gateway.recallCompanion();
      }
      director.setQuiet(data.quinnQuiet);
      hud.refreshActions();
    }
  });

  // --- The frame ----------------------------------------------------------------
  const ears = { x: 0, y: 1.7, z: 0 };
  const facing = { x: 0, y: 0, z: -1 };

  function tick(dt: number): void {
    simTime += dt;
    const reducedMotion = settings.get('reducedMotion');
    engine.stillGrain = reducedMotion;

    if (phase === 'title' || (phase === 'transition' && !input.enabled)) {
      // Behind the title: the empty Canvas, seen from where the player will stand.
      engine.camera.position.set(0, 1.7, 0);
      engine.camera.rotation.set(-0.04, 0, 0);
      world.update(dt, { x: 0, z: 0 });
      audio.update({ life: 0, whole: 0, carrying: 0, nearness: 0, source: null });
      return;
    }
    if (phase === 'paused') return;

    // The Run keeps its clock in real time and hurries the world along beside it.
    const real = dt;
    if (run.active) {
      if (run.paused) return;
      run.update(real);
      showRunClock();
      if (run.active) {
        if (!reducedMotion && runPan !== 0 && !player.isGuided) player.yaw += runPan * real;
        dt *= RUN_PACE;
      }
    }

    playTime += dt;
    player.update(dt, reducedMotion);
    const forward = player.forward();

    const focusChanged = interactions.update(player.position, forward);
    const focused = interactions.focused;
    // An open card carries its own action and the key for it; saying it twice is clutter.
    // In the demo nobody walks up to things, so the pill only ever carries the story's next step.
    const offered = tour.active ? (tour.offer()?.prompt ?? null) : null;
    const wanted = tour.active
      ? // After the Run, the tour still on offer is the same six stops, at the visitor's own pace.
        runSeen && offered === 'Start the tour'
        ? 'Go round again, slowly'
        : offered
      : demo && story.active
        ? ((debriefOffer() ?? story.offer())?.prompt ?? null)
        : focused
          ? focused.prompt()
          : ((debriefOffer() ?? story.offer())?.prompt ?? null);
    hud.setPrompt(wanted !== null && wanted === story.card?.primary?.label ? null : wanted);
    if (focusChanged && focused) audio.play('focus');

    host.update(dt, simTime, reducedMotion);
    if (straightTo && tour.show(straightTo)) straightTo = null;
    quest.update(dt, simTime, reducedMotion);
    story.update(dt, simTime, reducedMotion);
    // A quest's recordings are held only while that quest is in force.
    audio.wantVoice(invisibleCityManifest.id, story.active);
    director.setWorking(host.busy);
    director.update(real);
    quinn.update(dt, simTime, player.position, forward, reducedMotion);
    world.update(dt, player.position);
    marker.update(player.position, player.yaw, player.lift);
    hud.setView(player.viewName);
    // No card goes up while something is moving that the player is meant to watch.
    hud.updateBeats(real, host.busy || story.watching);
    // Keep the player's place in an unfinished quest, and let it go when there is none.
    if (visitDirty) {
      visitDirty = false;
      if (demo || touring) {
        // A demo or a tour is short: it keeps no place, and leaves alone one kept from a real visit.
      } else if (!story.active) {
        if (!pendingVisit) visits.clear();
      } else if (host.readyId === meridian.id) {
        pendingVisit = null;
        const data = story.checkpoint();
        const c = tale.chapter;
        if (data) visits.save({ quest: invisibleCityManifest.id, chapter: c ? { index: c.index, total: c.total } : null, data });
        else visits.clear();
      }
    }
    // Raised, the ring that marks where the player stands sits low in the picture, where the
    // captions are. The picture slides up just far enough to keep it in sight. The allowance
    // for the captions is fixed, so the picture does not move each time Quinn speaks.
    {
      const h = engine.canvas.clientHeight;
      let want = 0;
      if (player.lift > 0.04) {
        probe.set(player.position.x, 0, player.position.z).project(engine.camera);
        const unshifted = (-probe.y * 0.5 + 0.5) * h + viewShift;
        want = Math.min(h * 0.12, Math.max(0, unshifted + 46 - (h - CAPTION_ALLOWANCE)));
      }
      viewShift = reducedMotion ? want : viewShift + (want - viewShift) * (1 - Math.exp(-4 * dt));
      engine.setViewShift(viewShift);
    }
    // From high up everything is further from the eye; thin the haze so it does not all go white.
    (world.scene.fog as THREE.FogExp2).density = FOG_DENSITY * (1 - 0.55 * player.lift);
    // A carried thread ends in the player's hand, a little ahead and to the right of them.
    city.handAt.set(player.position.x + forward.x * 0.6 - forward.z * 0.2, 1.46, player.position.z + forward.z * 0.6 + forward.x * 0.2);

    // Sound is placed in the world: the listener is the player, the voice is where Quinn is.
    const cosPitch = Math.cos(player.pitch);
    ears.x = player.position.x;
    ears.z = player.position.z;
    facing.x = forward.x * cosPitch;
    facing.y = Math.sin(player.pitch);
    facing.z = forward.z * cosPitch;
    audio.setListener(ears, facing);
    audio.setVoicePosition(quinn.group.position);
    const cityHere = host.loaded === city;
    if (story.active) {
      audio.update({ life: meridian.life() * host.presence, whole: story.wholeness, carrying: 0, nearness: 0, source: meridian.centre });
    } else {
      audio.update({
        life: cityHere ? city.life() * host.presence : 0,
        whole: cityHere ? city.awake : 0,
        carrying: quest.carrying,
        nearness: quest.nearness,
        source: cityHere ? city.centre : null,
      });
    }

    // Names, the inspect card and the quest's one line of status sit on top of the world.
    engine.camera.updateMatrixWorld();
    overlay.update(engine.camera, engine.canvas.clientWidth, engine.canvas.clientHeight, tour.active ? tour.labels() : story.labels(), story.card, questStatus(), story.storyCheck, tour.open);
    // Opening a stop puts the debrief away; otherwise the debrief is what the sheet shows.
    if (debriefOpen && tour.open) debriefOpen = false;
    stopPanel.update(debriefOpen ? DEBRIEF_VIEW : tour.view);
    hud.setAskPlaceholder(story.awaitingReflection ? 'How would you open the conversation?' : null);

    // Tips: shown only until the player has clearly got it. A notice takes their place briefly.
    if (notice) {
      notice.left -= dt;
      hud.setCoach(notice.text);
      if (notice.left <= 0) {
        notice = null;
        hud.setCoach(null);
      }
    } else if (coachStage === 0 && playTime > 2.5) {
      hud.setCoach('Drag to look around. Walk with W A S D or the arrow keys.');
      if ((player.walked > 2.5 && player.looked > 0.4) || playTime > 40 || operator.last) {
        coachStage = 1;
        coachTimer = 0;
        hud.setCoach(null);
      }
    } else if (coachStage === 1 && director.nudges && !host.busy) {
      // Once Quinn has shown what can be done, say how to ask.
      coachTimer += dt;
      if (operator.last) coachTimer = 99;
      if (coachTimer > 6 && coachTimer < 20) hud.setCoach('Press T to ask Quinn for something. Q for a hint.');
      if (coachTimer >= 20) {
        coachStage = 2;
        hud.setCoach(null);
      }
    } else if (coachStage === 1) {
      hud.setCoach(null);
    }
    // Inside a quest, one line says how to take the step Quinn has just offered.
    if (!notice && coachStage > 0 && (story.active || tour.active)) {
      const tip = story.tip() ?? tour.tip();
      if (tip) hud.setCoach(tip);
      else if (coachStage === 2) hud.setCoach(null);
    }
  }

  engine.onUpdate((dt) => tick(dt));
  // Soft shadows and the floor's mirror image follow adaptive quality.
  engine.onTier((tier) => world.setQuality(tier));
  engine.onBeforeRender((renderer, camera) => world.renderReflection(renderer, camera));
  {
    // If the page was reloaded part-way through a quest, offer to go straight back to it.
    const kept = visits.load();
    if (kept && kept.quest === invisibleCityManifest.id) {
      const where = kept.chapter ? `, chapter ${kept.chapter.index} of ${kept.chapter.total}` : '';
      hud.offerContinue(`Continue ${invisibleCityManifest.title.replace(/^The /, 'the ')}${where}`);
    }
  }
  hud.showTitle();
  // A link can point straight at the practice room: `?go=practice`. It still waits for a press,
  // so nothing starts by itself; the press it waits for is simply the one that was asked for.
  if (params.get('go') === 'practice') {
    const direct = document.getElementById('btn-practice')!;
    direct.classList.add('primary');
    document.getElementById('btn-enter')!.classList.remove('primary');
    direct.focus();
  }
  engine.start();

  // Diagnostics for development and automated smoke tests. Not present in normal use.
  if (import.meta.env.DEV || params.has('debug')) {
    (window as unknown as Record<string, unknown>).__qw = {
      phase: () => phase,
      state: () => runtime.state,
      player: () => ({ ...player.position, yaw: player.yaw, guided: player.isGuided, walked: player.walked }),
      view: () => ({ lift: player.lift, target: player.liftTarget, name: player.viewName, suggested: player.liftIsSuggested, eye: engine.camera.position.toArray(), pitch: engine.camera.rotation.x }),
      setView: (lift: number) => player.chooseLift(lift),
      focused: () => interactions.focused?.id ?? null,
      context: () => gateway.getPlayerContext(),
      status: () => gateway.getQuestStatus(),
      quality: () => ({
        tier: engine.tier,
        fps: Math.round(engine.fps),
        drawCalls: engine.renderer.info.render.calls,
        triangles: engine.renderer.info.render.triangles,
      }),
      audio: () => audio.probe(),
      voice: () => ({ ready: audio.voiceReady, held: audio.voicesHeld, speechSupported: speech.supported, listening: speech.listening }),
      program: () => ({ phase: host.phase, loaded: host.loaded?.id ?? null, ready: host.readyId, presence: host.presence }),
      city: () => ({
        links: city.graph.pairs(),
        carrying: city.carryingFrom,
        connected: city.graph.allConnected,
        life: city.life(),
        awake: city.awake,
      }),
      post: (node: string) => {
        const p = city.post(node as never);
        return { x: p.x, z: p.z };
      },
      quinn: () => ({ state: quinn.state, visible: quinn.group.visible, ...quinn.floorPosition }),
      highlight: () => current().highlightedId,
      hasPath: () => current().guides.hasPath,
      questId: () => runtime.manifest.id,
      beat: () => hud.currentBeat,
      beatIsCard: () => hud.beatIsCard,
      demo: () => demo,
      tour: {
        snapshot: () => tour.snapshot(),
        show: (id: string) => tour.show(id),
        next: () => tour.next(),
        offer: () => tour.offer()?.prompt ?? null,
        enter: () => tour.enterSimulation(),
        trail: () => [...trailLog],
        start: () => enter(null, false, true),
      },
      startDemo: () => enter(null, true),
      run: {
        active: () => run.active,
        paused: () => run.paused,
        clock: () => run.clock,
        left: () => run.remaining,
        word: () => runWord.textContent,
        start: () => enter(null, false, true, true),
        pause: () => pauseRun(),
        skip: () => endRun(true),
      },
      profile: () => PROFILE,
      learning: () => ({ ...learning.state, reporting: reporter?.connected ?? false, standard: reporter?.version ?? null }),
      debrief: { open: () => openDebrief(), close: () => closeDebrief(), isOpen: () => debriefOpen, offered: () => debriefOffer() !== null },
      visit: () => visits.load(),
      confirming: () => hud.confirmOpen,
      beats: () => [...beatLog],
      chapter: () => tale.chapter,
      /** Quest 001, for the smoke test: the same calls the player's actions make. */
      story: {
        snapshot: () => story.snapshot(),
        post: (id: string) => {
          const p = meridian.post(id as never);
          return { x: p.x, z: p.z };
        },
        card: () => {
          const c = story.card;
          return c ? { id: c.id, title: c.title, tag: c.tag, body: c.body, note: c.note, primary: c.primary?.label ?? null, secondary: c.secondary?.label ?? null } : null;
        },
        labels: () => story.labels().map((l) => ({ id: l.id, title: l.title, sub: l.sub, reach: l.reach, alpha: l.alpha })),
        status: () => story.status(),
        offer: () => story.offer()?.prompt ?? null,
        inspect: (id: string) => story.inspect(id),
        clicked: (id: string) => story.clicked(id),
        finish: () => story.finishGuided(),
        send: (mode?: 'existing' | 'alternative') => story.sendPayment(mode),
        lens: (on: boolean) => story.setLens(on),
        connect: (id: string) => story.connect(id),
        remove: (id: string) => story.remove(id),
        seller: () => story.seeLikeSeller(),
        reflect: (text: string) => story.reflect(text),
        restart: () => story.restart(),
        actions: () => story.actions().map((a) => a.id),
        obstacles: () => host.obstacles.length,
      },
      lastRequest: () => operator.last,
      settings: () => ({
        muted: settings.get('muted'),
        reducedMotion: settings.get('reducedMotion'),
        quinnQuiet: settings.get('quinnQuiet'),
        voiceInput: settings.get('voiceInput'),
      }),
      ask: (text: string) => request(text, 'typed'),
      skipOpening: () => quest.skipOpening(),
      perform: (interaction: string, node: string) => quest.perform(interaction, node),
      gateway,
      /** Runs the simulation forward without waiting for real time. */
      advance: (seconds: number) => {
        for (let t = 0; t < seconds; t += 1 / 30) tick(1 / 30);
      },
      // For capturing film: hold the clock, then move the world on by exactly one step at a time.
      hold: (on: boolean) => (engine.held = on),
      step: (dt: number) => tick(dt),
      teleport: (x: number, z: number, yawDeg = 0) => player.place(x, z, (yawDeg * Math.PI) / 180),
      look: (yawDeg: number, pitchDeg = 0) => {
        player.yaw = (yawDeg * Math.PI) / 180;
        player.pitch = (pitchDeg * Math.PI) / 180;
      },
    };
  }
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!canvas.getContext('webgl2');
  } catch {
    return false;
  }
}

if (supportsWebGL()) {
  boot();
} else {
  const title = document.querySelector('.title-inner');
  if (title) {
    const note = document.createElement('p');
    note.textContent =
      'QuestWorld needs WebGL 2, which this browser or device has switched off. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration enabled.';
    title.querySelector('#btn-enter')?.replaceWith(note);
  }
}
