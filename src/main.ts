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
import { GenesisQuest } from './quests/000-genesis/GenesisQuest';
import { LAYOUT, genesisManifest } from './quests/000-genesis/manifest';
import { Hud } from './ui/Hud';
import { World } from './world/World';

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

  // --- The shell -------------------------------------------------------------
  const engine = new Engine(document.getElementById('stage')!, quality);
  const world = new World(LAYOUT);
  engine.setScene(world.scene);
  world.attachEnvironment(engine.renderer);

  const input = new Input(engine.canvas);
  const player = new PlayerController(engine.camera, input, world.plaza.obstacles, LAYOUT.walkRadius);
  const interactions = new InteractionSystem();
  const audio = new AudioEngine();
  audio.setVolume(settings.get('volume'));
  audio.setMuted(settings.get('muted'));
  // Quinn's recorded voice is a local file; it is fetched now and decoded when sound starts.
  void audio.preloadVoice(`${import.meta.env.BASE_URL}assets/voice/`);

  // --- The quest and the companion -------------------------------------------
  const runtime = new QuestRuntime(genesisManifest, bus);
  const quinn = new Quinn();
  world.scene.add(quinn.group);

  let quest: GenesisQuest;
  let director: ScriptedQuinn;

  const effects: CompanionEffects = {
    highlight: (id) => {
      // Pointing at the miniature brings it into being, if it is not there yet.
      if (id === 'model') quest.revealModel();
      world.setHighlight(id);
    },
    showPath: (id) => {
      const e = quest.entity(id);
      if (!e) return;
      world.setHighlight(id);
      world.plaza.showPath({ x: player.position.x, z: player.position.z }, e);
      bus.emit('moment', { id: 'path' });
    },
    lead: (id) => {
      const e = quest.entity(id);
      if (e) director.lead(e);
    },
    replay: (momentId) => momentId === 'awakening' && quest.replayAwakening(),
    setDismissed: (dismissed) => settings.set('quinnQuiet', dismissed),
    focusedEntity: () => interactions.focused?.id ?? null,
  };
  const gateway = new CompanionGateway(runtime, effects, ['awakening']);
  if (settings.get('quinnQuiet')) gateway.dismissCompanion();
  director = new ScriptedQuinn(bus, runtime, gateway, quinn, audio);
  quest = new GenesisQuest(
    bus,
    runtime,
    world,
    player,
    interactions,
    () => director.busy,
    () => audio.voiceReady,
  );

  // --- Interface --------------------------------------------------------------
  let phase: Phase = 'title';
  let simTime = 0;
  let playTime = 0;
  let coachStage = 0;
  let coachTimer = 0;

  const focusWorld = (): void => engine.canvas.focus({ preventScroll: true });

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
        if (runtime.can('replay')) list.push({ id: 'replay', label: 'Watch the city wake again' });
        if (list.length) list.push('divider');
        if (gateway.isDismissed) {
          list.push({ id: 'quinn-recall', label: 'Call Quinn back' });
        } else {
          list.push({ id: 'quinn-hint', label: 'Ask Quinn for a hint' });
          list.push({ id: 'quinn-quiet', label: 'Ask Quinn to stay quiet' });
        }
        return list;
      },
    },
    focusWorld,
  );

  function runAction(id: string): void {
    audio.play('ui');
    if (id === 'quinn-hint') bus.emit('companion:call', {});
    else if (id === 'quinn-quiet') gateway.dismissCompanion();
    else if (id === 'quinn-recall') gateway.recallCompanion();
    else if (id === 'replay') gateway.replayMoment('awakening');
    else quest.actions().find((a) => a.id === id)?.run();
  }

  async function enter(): Promise<void> {
    if (phase !== 'title') return;
    phase = 'transition';
    audio.start();
    audio.setVolume(settings.get('volume'));
    audio.setMuted(settings.get('muted'));
    hud.hideTitle();
    // Out through white: the player arrives in the Threshold, where nothing is loaded yet.
    await hud.fade(true, 650, 'light');

    const entry = genesisManifest.entryPoint;
    player.place(entry.x, entry.z, (entry.facingDeg * Math.PI) / 180, 0);
    playTime = 0;
    coachStage = 0;
    coachTimer = 0;
    phase = 'playing';
    input.setEnabled(true);
    focusWorld();
    audio.play('arrive');
    director.greet();
    // No camera movement: the white simply becomes a place.
    void hud.fade(false, settings.get('reducedMotion') ? 500 : 1500, 'light');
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
    await hud.fade(true, 500, 'dark');
    // Nothing about this visit is kept: the city returns to how it was found.
    director.reset();
    runtime.reset();
    quest.reset();
    interactions.clearFocus();
    player.cancelGuide();
    hud.setCaption(null);
    hud.setPrompt(null);
    hud.setCoach(null);
    phase = 'title';
    hud.showTitle();
    void hud.fade(false, 600, 'dark');
  }

  // --- Input ------------------------------------------------------------------
  input.onAction((action) => {
    if (action === 'menu') {
      if (hud.actionsOpen) hud.toggleActions(false);
      else togglePause();
      return;
    }
    if (phase !== 'playing') return;
    if (action === 'interact') interactions.interact();
    else if (action === 'companion') bus.emit('companion:call', {});
    else if (action === 'guide') quest.guideToPrimary();
    else if (action === 'mute') settings.set('muted', !settings.get('muted'));
  });

  const ndc = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  input.onClick((x, y) => {
    if (phase !== 'playing') return;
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
  bus.on('moment', (m) => audio.play(m.id));
  bus.on('quest:state', () => hud.refreshActions());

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
  const titleLook = new THREE.Vector3(0, 17, 0);

  function tick(dt: number): void {
    simTime += dt;
    const reducedMotion = settings.get('reducedMotion');
    const viewportHeight = engine.viewportHeight;

    if (phase === 'title' || (phase === 'transition' && !input.enabled)) {
      // A still, distant view of the sleeping Nexus behind the title.
      const sway = reducedMotion ? 0 : Math.sin(simTime * 0.06) * 0.22;
      engine.camera.position.set(Math.sin(sway) * 64, 6.5, Math.cos(sway) * 64);
      engine.camera.lookAt(titleLook);
      world.update({ time: simTime, dt, reducedMotion, awaken: 0, carrying: 0, viewportHeight });
      engine.setBloomScale(1);
      engine.setVignette(0.3);
      audio.update(0, 0, 0);
      return;
    }
    if (phase === 'paused') return;

    playTime += dt;
    player.update(dt, reducedMotion);

    const focusChanged = interactions.update(player.position, player.forward());
    const focused = interactions.focused;
    hud.setPrompt(focused ? focused.prompt() : null);
    if (focusChanged && focused) audio.play('focus');

    quest.update(dt, simTime, engine.camera, reducedMotion, viewportHeight);
    director.update(dt);
    quinn.ink = world.blank;
    quinn.update(dt, simTime, player.position, player.forward(), reducedMotion);
    audio.update(world.awakeLevel, quest.carrying, quest.nearness, world.blank);
    // White must not glow: bloom returns as the city does.
    engine.setBloomScale(1 - world.blank);
    engine.setVignette(0.3 - world.blank * 0.2);
    engine.stillGrain = reducedMotion;

    // Onboarding tips: shown only until the player has clearly got it.
    if (coachStage === 0 && playTime > 2.5) {
      hud.setCoach('Drag to look around. Walk with W A S D or the arrow keys.');
      if ((player.walked > 2.5 && player.looked > 0.4) || playTime > 45) {
        coachStage = 1;
        coachTimer = 0;
        hud.setCoach(null);
      }
    } else if (coachStage === 1 && runtime.state !== 'threshold' && runtime.state !== 'loading') {
      coachTimer += dt;
      if (coachTimer > 1.5) hud.setCoach('Press Q whenever you want Quinn.');
      if (coachTimer > 9) {
        coachStage = 2;
        hud.setCoach(null);
      }
    }
  }

  engine.onUpdate((dt) => tick(dt));
  // Live reflections in the plaza floor, at a resolution that follows adaptive quality.
  engine.onTier((tier) => world.setReflectionScale(tier === 'high' ? 0.5 : tier === 'medium' ? 0.35 : 0));
  engine.onBeforeRender((renderer, camera) => world.renderReflection(renderer, camera));
  hud.showTitle();
  engine.start();

  // Diagnostics for development and automated smoke tests. Not present in normal use.
  if (import.meta.env.DEV || params.has('debug')) {
    (window as unknown as Record<string, unknown>).__qw = {
      phase: () => phase,
      state: () => runtime.state,
      awaken: () => quest.awaken,
      awakeLevel: () => world.awakeLevel,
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
      highlight: () => world.highlight,
      blank: () => world.blank,
      voice: () => ({ ready: audio.voiceReady }),
      skipThreshold: () => quest.skipThreshold(),
      hasPath: () => world.plaza.hasPath,
      settings: () => ({
        muted: settings.get('muted'),
        reducedMotion: settings.get('reducedMotion'),
        quinnQuiet: settings.get('quinnQuiet'),
      }),
      perform: (id: string) => quest.perform(id),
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
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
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
      'QuestWorld needs WebGL, which this browser or device has switched off. Try a current version of Chrome, Edge, Firefox or Safari with hardware acceleration enabled.';
    title.querySelector('#btn-enter')?.replaceWith(note);
  }
}
