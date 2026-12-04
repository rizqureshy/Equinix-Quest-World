import * as THREE from 'three';
import { AudioEngine } from './audio/AudioEngine';
import { CompanionGateway, type CompanionEffects } from './companion/CompanionGateway';
import { Quinn } from './companion/Quinn';
import { ScriptedQuinn } from './companion/ScriptedQuinn';
import { Engine, type QualitySetting } from './core/Engine';
import { EventBus, type WorldEvents } from './core/EventBus';
import { Input } from './core/Input';
import { InteractionSystem } from './core/Interaction';
import { PlayerController } from './core/PlayerController';
import { QuestRuntime } from './core/QuestRuntime';
import { Settings, type StorageLike } from './core/Settings';
import { Operator } from './operator/Operator';
import { SpeechInput } from './operator/SpeechInput';
import { Colonnade } from './programs/Colonnade';
import { ProgramHost } from './programs/Program';
import { CityProgram } from './programs/city/CityProgram';
import { GenesisQuest } from './quests/000-genesis/GenesisQuest';
import { WALK_RADIUS, genesisManifest } from './quests/000-genesis/manifest';
import { Hud } from './ui/Hud';
import { Canvas } from './world/Canvas';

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
  const host = new ProgramHost(world.scene, bus, [new Colonnade(), city]);

  const input = new Input(engine.canvas);
  const player = new PlayerController(engine.camera, input, host.obstacles, WALK_RADIUS);
  const interactions = new InteractionSystem();
  const audio = new AudioEngine();
  audio.setVolume(settings.get('volume'));
  audio.setMuted(settings.get('muted'));
  // Quinn's recorded voice is a local file; it is fetched now and decoded when sound starts.
  void audio.preloadVoice(`${import.meta.env.BASE_URL}assets/voice/`);

  // --- The quest, the companion and the operator ---------------------------------
  const runtime = new QuestRuntime(genesisManifest, bus);
  const quinn = new Quinn();
  world.scene.add(quinn.group);

  let quest: GenesisQuest;
  let director: ScriptedQuinn;

  const effects: CompanionEffects = {
    highlight: (id) => quest.highlight(id),
    showPath: (id) => {
      quest.showPath(id);
      const at = quest.entity(id);
      if (at) bus.emit('moment', { id: 'path', at });
    },
    lead: (id) => {
      const e = quest.entity(id);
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
    resetProgram: () => quest.clearThreads(),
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
    hud.setHeard(text);
    bus.emit('request', { text, via });
  }

  const hud = new Hud(
    settings,
    {
      onEnter: () => void enter(),
      onResume: () => resume(),
      onLeave: () => void leave(),
      onMenu: () => togglePause(),
      onAction: (id) => runAction(id),
      listActions: () => {
        const list: ({ id: string; label: string } | 'divider')[] = quest.actions().map((a) => ({ id: a.id, label: a.label }));
        if (list.length) list.push('divider');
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
      suggestions: () => quest.suggestions(),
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

  function runAction(id: string): void {
    audio.play('ui');
    if (id === 'quinn-hint') bus.emit('companion:call', {});
    else if (id === 'quinn-quiet') gateway.dismissCompanion();
    else if (id === 'quinn-recall') gateway.recallCompanion();
    else quest.actions().find((a) => a.id === id)?.run();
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

  async function enter(): Promise<void> {
    if (phase !== 'title') return;
    phase = 'transition';
    audio.start();
    audio.setVolume(settings.get('volume'));
    audio.setMuted(settings.get('muted'));
    hud.hideTitle();
    await hud.fade(true, 600);

    const entry = genesisManifest.entryPoint;
    player.place(entry.x, entry.z, (entry.facingDeg * Math.PI) / 180, 0);
    playTime = 0;
    coachStage = 0;
    coachTimer = 0;
    notice = null;
    phase = 'playing';
    input.setEnabled(true);
    focusWorld();
    audio.play('arrive');
    director.greet();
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
    quest.reset();
    interactions.clearFocus();
    player.cancelGuide();
    hud.setCaption(null);
    hud.setPrompt(null);
    hud.setCoach(null);
    hud.setHeard(null);
    phase = 'title';
    hud.showTitle();
    void hud.fade(false, 600);
  }

  // --- Input ------------------------------------------------------------------
  input.onAction((action) => {
    if (action === 'menu') {
      if (hud.actionsOpen) hud.toggleActions(false);
      else if (hud.askOpen) hud.closeAsk();
      else togglePause();
      return;
    }
    if (phase !== 'playing') return;
    if (action === 'interact') interactions.interact();
    else if (action === 'companion') bus.emit('companion:call', {});
    else if (action === 'guide') quest.guideToPrimary();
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
    const id = quest.pick(raycaster.ray.origin, raycaster.ray.direction);
    if (!id) return;
    // Click something within reach to use it; click something far away to walk to it.
    if (interactions.focused?.id === id) interactions.interact();
    else quest.guideTo(id);
  });

  // --- Wiring between systems ---------------------------------------------------
  bus.on('caption', (c) => hud.setCaption(c));
  // Everything that happens in the world is heard from where it happens.
  bus.on('moment', (m) => audio.play(m.id, m.at));
  bus.on('quest:state', () => hud.refreshActions());
  bus.on('program', () => hud.refreshActions());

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

    playTime += dt;
    player.update(dt, reducedMotion);
    const forward = player.forward();

    const focusChanged = interactions.update(player.position, forward);
    const focused = interactions.focused;
    hud.setPrompt(focused ? focused.prompt() : null);
    if (focusChanged && focused) audio.play('focus');

    host.update(dt, simTime, reducedMotion);
    quest.update(dt, simTime, reducedMotion);
    director.setWorking(host.busy);
    director.update(dt);
    quinn.update(dt, simTime, player.position, forward, reducedMotion);
    world.update(dt, player.position);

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
    audio.update({
      life: cityHere ? city.life() * host.presence : 0,
      whole: cityHere ? city.awake : 0,
      carrying: quest.carrying,
      nearness: quest.nearness,
      source: cityHere ? city.centre : null,
    });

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
  }

  engine.onUpdate((dt) => tick(dt));
  // Soft shadows and the floor's mirror image follow adaptive quality.
  engine.onTier((tier) => world.setQuality(tier));
  engine.onBeforeRender((renderer, camera) => world.renderReflection(renderer, camera));
  hud.showTitle();
  engine.start();

  // Diagnostics for development and automated smoke tests. Not present in normal use.
  if (import.meta.env.DEV || params.has('debug')) {
    (window as unknown as Record<string, unknown>).__qw = {
      phase: () => phase,
      state: () => runtime.state,
      player: () => ({ ...player.position, yaw: player.yaw, guided: player.isGuided, walked: player.walked }),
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
      voice: () => ({ ready: audio.voiceReady, speechSupported: speech.supported, listening: speech.listening }),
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
      highlight: () => quest.highlightedId,
      hasPath: () => quest.guides.hasPath,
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
