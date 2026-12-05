interface SpokenLine {
  /** The sprite this line is in. */
  set: string;
  start: number;
  duration: number;
}

interface VoiceSet {
  /** The file as downloaded. Kept, so that a sprite can be let go and decoded again. */
  bytes: ArrayBuffer | null;
  buffer: AudioBuffer | null;
  wanted: boolean;
  decoding: boolean;
}

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** What the sound follows each frame. */
export interface SoundFrame {
  /** 0..1: how much of the loaded simulation can reach something. */
  life: number;
  /** 0..1: everything can reach everything. */
  whole: number;
  /** 1 while a thread is carried. */
  carrying: number;
  /** 0..1: how close the carried thread is to somewhere it could land. */
  nearness: number;
  /** Where the simulation is, if one is loaded. Its sound comes from there. */
  source: Point3 | null;
}

/**
 * The sound of QuestWorld, synthesized entirely with Web Audio, and placed in space.
 *
 * The empty Canvas is almost silent: a faint, airy room tone, so that silence does not feel
 * like a fault. Things that arrive are heard arriving, from where they arrive. A loaded
 * simulation has its own sound, which comes from where it stands and grows as its parts
 * reach each other. Quinn's voice comes from Quinn.
 *
 * Quinn's voice is a set of local recordings (a generated voice, see public/assets/manifest.json),
 * one sprite per quest, indexed by the exact text of each line. If it is missing, or a line has no recording,
 * a short synthesized chirp stands in. Sound is never the only channel: every cue here
 * has a visual or text counterpart, and every spoken line is captioned.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private analyser!: AnalyserNode;
  private dry!: GainNode;
  private wet!: GainNode;
  private awakeGain!: GainNode;
  private carryGain!: GainNode;
  private carryOsc!: OscillatorNode;
  private padFilter!: BiquadFilterNode;
  private volume = 0.8;
  private muted = false;
  private awake = 0;
  private nextBell = 0;
  private bellIndex = 0;
  private blankGain!: GainNode;
  private voicePan: StereoPannerNode | null = null;
  private voiceNear!: GainNode;
  private ears: Point3 = { x: 0, y: 0, z: 0 };
  private facing: Point3 = { x: 0, y: 0, z: -1 };
  private sourcePanner!: PannerNode;
  /** Where one-shot sounds are sent while a placed moment is being built. */
  private placed: AudioNode | null = null;
  /** Quinn's recordings, one sprite per quest. Only the home quest's is held all the time. */
  private voiceSets = new Map<string, VoiceSet>();
  private voiceLines = new Map<string, SpokenLine>();
  private voiceGain!: GainNode;
  private speaking: AudioBufferSourceNode | null = null;
  private voiceFailed = false;
  private voiceHome: string | null = null;

  /**
   * Fetches Quinn's recorded voice. Safe to call before any user gesture: the files are only
   * downloaded here, and decoded once sound is allowed to start. The first sprite in the
   * index belongs to the home quest and stays decoded; any other is decoded while its quest
   * is in force (see `wantVoice`) and let go afterwards, so that a long script does not sit
   * in memory as uncompressed sound.
   */
  async preloadVoice(baseUrl: string): Promise<void> {
    try {
      const index = (await (await fetch(`${baseUrl}quinn.json`)).json()) as {
        sprites: { id: string; file: string; lines: { text: string; start: number; duration: number }[] }[];
      };
      await Promise.all(
        index.sprites.map(async (sprite, i) => {
          const bytes = await (await fetch(`${baseUrl}${sprite.file}`)).arrayBuffer();
          for (const line of sprite.lines) this.voiceLines.set(line.text, { set: sprite.id, start: line.start, duration: line.duration });
          const known = this.voiceSets.get(sprite.id);
          this.voiceSets.set(sprite.id, { bytes, buffer: null, wanted: i === 0 || known?.wanted === true, decoding: false });
          if (i === 0) this.voiceHome = sprite.id;
        }),
      );
      this.decodeVoice();
    } catch {
      // No recording available: Quinn falls back to the synthesized chirp, captions carry the words.
      this.voiceFailed = true;
    }
  }

  /** Says whether a quest's recordings should be ready to play. The home quest's always are. */
  wantVoice(id: string, wanted: boolean): void {
    const set = this.voiceSets.get(id) ?? { bytes: null, buffer: null, wanted: false, decoding: false };
    this.voiceSets.set(id, set);
    if (id === this.voiceHome || set.wanted === wanted) return;
    set.wanted = wanted;
    if (wanted) this.decodeVoice();
    else set.buffer = null;
  }

  private decodeVoice(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const set of this.voiceSets.values()) {
      if (!set.wanted || !set.bytes || set.buffer || set.decoding) continue;
      set.decoding = true;
      // Decoding detaches the bytes it is given, so it is handed a copy and the download is kept.
      ctx.decodeAudioData(set.bytes.slice(0)).then(
        (buffer) => {
          set.decoding = false;
          if (set.wanted) set.buffer = buffer;
        },
        () => {
          set.decoding = false;
          set.bytes = null;
          if (set === this.voiceSets.get(this.voiceHome ?? '')) this.voiceFailed = true;
        },
      );
    }
  }

  /** The quests whose recordings are decoded and ready to play right now. */
  get voicesHeld(): string[] {
    return [...this.voiceSets].filter(([, set]) => set.buffer !== null).map(([id]) => id);
  }

  /** True once Quinn's recording can be played, or once it is known that it never will be. */
  get voiceReady(): boolean {
    return this.voiceFailed || (this.voiceHome !== null && this.voiceSets.get(this.voiceHome)?.buffer != null);
  }

  /**
   * Speaks a line in Quinn's recorded voice. Returns its length in seconds, or null when
   * there is no recording for this exact text (a chirp plays instead).
   */
  speak(text: string): number | null {
    const ctx = this.ctx;
    const line = this.voiceLines.get(text);
    const buffer = line ? this.voiceSets.get(line.set)?.buffer : null;
    if (!ctx || ctx.state !== 'running' || !line || !buffer) {
      this.chirp(text);
      return null;
    }
    this.stopSpeech();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.voiceGain);
    source.start(ctx.currentTime + 0.02, line.start, line.duration);
    source.onended = () => {
      if (this.speaking === source) this.speaking = null;
    };
    this.speaking = source;
    return line.duration;
  }

  /** Cuts Quinn off mid-sentence, without a click. */
  stopSpeech(): void {
    const ctx = this.ctx;
    const source = this.speaking;
    if (!ctx || !source) return;
    this.speaking = null;
    const now = ctx.currentTime;
    this.voiceGain.gain.cancelScheduledValues(now);
    this.voiceGain.gain.setValueAtTime(this.voiceGain.gain.value, now);
    this.voiceGain.gain.linearRampToValueAtTime(0, now + 0.06);
    this.voiceGain.gain.setValueAtTime(1, now + 0.08);
    try {
      source.stop(now + 0.07);
    } catch {
      // Already stopped.
    }
  }

  /** Must be called from a user gesture. Safe to call more than once. */
  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
    } catch {
      this.ctx = null;
      return;
    }
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 6;
    this.master.connect(limiter).connect(ctx.destination);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    limiter.connect(this.analyser);

    this.dry = ctx.createGain();
    this.dry.connect(this.master);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.55;
    const reverb = ctx.createConvolver();
    reverb.buffer = this.impulse(ctx, 4.2);
    this.wet.connect(reverb).connect(this.master);

    // Quinn's voice is a companion's, close by: it leans gently toward wherever Quinn is and
    // falls back a little with distance, but is never thrown hard to one side or filtered
    // by a model of the head. That kind of placement made a moving voice sound thin and
    // processed. The top is rounded off and the body lifted slightly, so it sits warm.
    this.voiceGain = ctx.createGain();
    const warmth = ctx.createBiquadFilter();
    warmth.type = 'lowshelf';
    warmth.frequency.value = 220;
    warmth.gain.value = 1.5;
    const soften = ctx.createBiquadFilter();
    soften.type = 'highshelf';
    soften.frequency.value = 5200;
    soften.gain.value = -4.5;
    this.voiceNear = ctx.createGain();
    let voiceOut: AudioNode = this.voiceGain.connect(warmth).connect(soften).connect(this.voiceNear);
    if (typeof ctx.createStereoPanner === 'function') {
      this.voicePan = ctx.createStereoPanner();
      voiceOut = voiceOut.connect(this.voicePan);
    }
    const voiceLevel = ctx.createGain();
    voiceLevel.gain.value = 0.9;
    const voiceRoom = ctx.createGain();
    voiceRoom.gain.value = 0.12;
    voiceOut.connect(voiceLevel).connect(this.master);
    voiceOut.connect(voiceRoom).connect(this.wet);
    this.decodeVoice();

    // The Canvas itself: a near-silent room tone, always there.
    this.blankGain = ctx.createGain();
    this.blankGain.gain.value = 1;
    this.blankGain.connect(this.dry);
    this.buildRoomTone(ctx);

    // Whatever is loaded sounds from where it stands.
    this.sourcePanner = this.panner(ctx, 6, 0.8);
    this.sourcePanner.connect(this.dry);
    const sourceRoom = ctx.createGain();
    sourceRoom.gain.value = 0.5;
    this.sourcePanner.connect(sourceRoom).connect(this.wet);
    this.buildAwakeLayers(ctx);
    this.buildCarryTone(ctx);
    this.nextBell = ctx.currentTime + 4;
  }

  private panner(ctx: AudioContext, refDistance: number, rolloff: number): PannerNode {
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDistance;
    p.rolloffFactor = rolloff;
    p.maxDistance = 120;
    return p;
  }

  private setPosition(p: PannerNode, at: Point3): void {
    const now = this.ctx!.currentTime;
    if (p.positionX) {
      p.positionX.setTargetAtTime(at.x, now, 0.05);
      p.positionY.setTargetAtTime(at.y, now, 0.05);
      p.positionZ.setTargetAtTime(at.z, now, 0.05);
    } else {
      p.setPosition(at.x, at.y, at.z);
    }
  }

  /** Where the player's ears are, and which way they face. Call every frame. */
  setListener(at: Point3, forward: Point3): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.ears = at;
    this.facing = forward;
    const l = ctx.listener;
    const now = ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(at.x, now, 0.03);
      l.positionY.setTargetAtTime(at.y, now, 0.03);
      l.positionZ.setTargetAtTime(at.z, now, 0.03);
      l.forwardX.setTargetAtTime(forward.x, now, 0.03);
      l.forwardY.setTargetAtTime(forward.y, now, 0.03);
      l.forwardZ.setTargetAtTime(forward.z, now, 0.03);
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else {
      l.setPosition(at.x, at.y, at.z);
      l.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0);
    }
  }

  /** Where Quinn is, so that the voice comes from there. Call every frame. */
  setVoicePosition(at: Point3): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const place = voicePlacement(this.ears, this.facing, at);
    const now = ctx.currentTime;
    this.voicePan?.pan.setTargetAtTime(place.pan, now, 0.3);
    this.voiceNear.gain.setTargetAtTime(place.gain, now, 0.4);
  }

  get available(): boolean {
    return this.ctx !== null;
  }

  /** Diagnostics: context state and the current output peak (0..1). */
  probe(): { state: string; peak: number } {
    if (!this.ctx) return { state: 'unavailable', peak: 0 };
    const data = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v));
    return { state: this.ctx.state, peak };
  }

  private out(node: AudioNode, reverbSend = 0.5): void {
    node.connect(this.placed ?? this.dry);
    if (reverbSend > 0) {
      const send = this.ctx!.createGain();
      send.gain.value = reverbSend;
      node.connect(send).connect(this.wet);
    }
  }

  /** A synthetic room: decaying stereo noise. Gives the white its sense of endless size. */
  private impulse(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6);
      }
    }
    return buffer;
  }

  private noise(ctx: AudioContext, seconds = 3): AudioBufferSourceNode {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      // Brown-ish noise: integrated white noise, soft and windy.
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    return src;
  }

  /** The Canvas: a soft, airy nothing, so that silence does not feel like a fault. */
  private buildRoomTone(ctx: AudioContext): void {
    const air = this.noise(ctx, 4);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    band.Q.value = 0.4;
    const level = ctx.createGain();
    level.gain.value = 0.012;
    air.connect(band).connect(level).connect(this.blankGain);
    air.start();
    const hum = ctx.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = 196;
    const humLevel = ctx.createGain();
    humLevel.gain.value = 0.006;
    hum.connect(humLevel).connect(this.blankGain);
    hum.start();
  }

  private buildAwakeLayers(ctx: AudioContext): void {
    this.awakeGain = ctx.createGain();
    this.awakeGain.gain.value = 0;
    this.awakeGain.connect(this.sourcePanner);

    // A warm, open chord (A, E, B, C#, F#): hopeful without being triumphant.
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 500;
    this.padFilter.Q.value = 0.6;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.05;
    this.padFilter.connect(padGain).connect(this.awakeGain);
    for (const freq of [110, 164.81, 246.94, 277.18, 369.99]) {
      for (const detune of [-7, 6]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        osc.connect(this.padFilter);
        osc.start();
      }
    }
    const sweep = ctx.createOscillator();
    sweep.frequency.value = 0.05;
    const sweepGain = ctx.createGain();
    sweepGain.gain.value = 260;
    sweep.connect(sweepGain).connect(this.padFilter.frequency);
    sweep.start();

    // Shimmer: high partials drifting in and out.
    for (const [freq, rate] of [
      [880, 0.11],
      [1318.5, 0.07],
      [1975.5, 0.05],
    ]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = 0.006;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rate;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.006;
      lfo.connect(lfoGain).connect(g.gain);
      osc.connect(g).connect(this.awakeGain);
      osc.start();
      lfo.start();
    }

    // Activity: a slow, soft pulse, like a city breathing.
    const pulse = ctx.createOscillator();
    pulse.type = 'sine';
    pulse.frequency.value = 110;
    const pulseGain = ctx.createGain();
    pulseGain.gain.value = 0;
    const pulseLfo = ctx.createOscillator();
    pulseLfo.frequency.value = 0.5;
    const pulseDepth = ctx.createGain();
    pulseDepth.gain.value = 0.05;
    pulseLfo.connect(pulseDepth).connect(pulseGain.gain);
    pulse.connect(pulseGain).connect(this.awakeGain);
    pulse.start();
    pulseLfo.start();
  }

  private buildCarryTone(ctx: AudioContext): void {
    // While the thread is carried it sings quietly, rising as it nears somewhere it can connect.
    this.carryGain = ctx.createGain();
    this.carryGain.gain.value = 0;
    this.carryOsc = ctx.createOscillator();
    this.carryOsc.type = 'triangle';
    this.carryOsc.frequency.value = 220;
    const tremolo = ctx.createOscillator();
    tremolo.frequency.value = 5.5;
    const tremGain = ctx.createGain();
    tremGain.gain.value = 0.012;
    tremolo.connect(tremGain).connect(this.carryGain.gain);
    this.carryOsc.connect(this.carryGain);
    this.out(this.carryGain, 0.7);
    this.carryOsc.start();
    tremolo.start();
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    this.applyMaster();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMaster();
  }

  private applyMaster(): void {
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }

  /** Called every frame with what the sound should follow. */
  update(frame: SoundFrame): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const level = frame.source ? frame.life * 0.55 + frame.whole * 0.45 : 0;
    this.awake = frame.whole;
    if (frame.source) this.setPosition(this.sourcePanner, frame.source);
    this.awakeGain.gain.setTargetAtTime(level, now, 0.4);
    this.padFilter.frequency.setTargetAtTime(420 + frame.life * 500 + frame.whole * 700, now, 0.5);
    this.carryGain.gain.setTargetAtTime(frame.carrying * 0.035, now, 0.15);
    this.carryOsc.frequency.setTargetAtTime(220 + frame.nearness * 220, now, 0.2);

    if (now >= this.nextBell) {
      if (frame.whole > 0.6 && frame.source) this.at(frame.source, () => this.bell(now));
      this.nextBell = now + 2.8 + Math.random() * 4.5;
    }
  }

  /** Runs `make` with its sounds placed at a point in the world. */
  private at(point: Point3, make: () => void): void {
    const ctx = this.ctx!;
    const p = this.panner(ctx, 4, 0.7);
    p.positionX ? ((p.positionX.value = point.x), (p.positionY.value = point.y), (p.positionZ.value = point.z)) : p.setPosition(point.x, point.y, point.z);
    p.connect(this.dry);
    this.placed = p;
    try {
      make();
    } finally {
      this.placed = null;
    }
    // One-shots are short; release the panner once they are certainly over.
    setTimeout(() => p.disconnect(), 12000);
  }

  /** Sparse bell notes over the chord of a fully connected city: the restrained score. */
  private bell(at: number): void {
    const scale = [440, 554.37, 659.25, 739.99, 987.77, 659.25, 880];
    this.bellIndex = (this.bellIndex + 1 + Math.floor(Math.random() * 3)) % scale.length;
    this.tone(scale[this.bellIndex], at, 2.6, 0.045 * this.awake, 'sine', 0.9, 2.01);
  }

  /** A band of noise swept across the spectrum: matter arriving, or leaving. */
  private shimmer(from: number, to: number, duration: number, level: number): void {
    const ctx = this.ctx!;
    const at = ctx.currentTime;
    const src = this.noise(ctx, 2);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 5;
    band.frequency.setValueAtTime(from, at);
    band.frequency.exponentialRampToValueAtTime(to, at + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + duration * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    src.connect(band).connect(g);
    this.out(g, 0.8);
    src.start(at);
    src.stop(at + duration + 0.1);
  }

  private tone(
    freq: number,
    at: number,
    duration: number,
    level: number,
    type: OscillatorType = 'sine',
    reverb = 0.6,
    overtone = 0,
  ): void {
    const ctx = this.ctx;
    if (!ctx || level <= 0) return;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    osc.connect(g);
    osc.start(at);
    osc.stop(at + duration + 0.05);
    if (overtone > 0) {
      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.value = freq * overtone;
      const g2 = ctx.createGain();
      g2.gain.value = 0.3;
      o2.connect(g2).connect(g);
      o2.start(at);
      o2.stop(at + duration + 0.05);
    }
    this.out(g, reverb);
  }

  private sweepTone(from: number, to: number, duration: number, level: number, type: OscillatorType = 'sine'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const at = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + duration * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(g);
    this.out(g, 0.8);
    osc.start(at);
    osc.stop(at + duration + 0.05);
  }

  /** One-shot sounds for named moments, heard from `at` when given. Unknown names are ignored. */
  play(moment: string, at?: Point3): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (at) this.at(at, () => this.sound(moment));
    else this.sound(moment);
  }

  private sound(moment: string): void {
    const now = this.ctx!.currentTime;
    switch (moment) {
      case 'arrive':
        this.sweepTone(90, 240, 2.4, 0.06);
        this.tone(659.25, now + 1.1, 3, 0.03, 'sine', 0.9, 2);
        break;
      case 'focus':
        this.tone(1320, now, 0.12, 0.012, 'sine', 0.3);
        break;
      case 'materialize':
        // Matter arriving: a rising breath of noise, a low swell, and small bright ticks as pieces land.
        this.shimmer(240, 5200, 4.4, 0.5);
        this.sweepTone(70, 196, 4.2, 0.11);
        for (let i = 0; i < 14; i++) {
          const t = now + 0.5 + i * 0.27 + Math.random() * 0.08;
          this.tone(1318.5 * (1 + (i % 5) * 0.122), t, 0.22, 0.012, 'sine', 0.6);
        }
        this.tone(392, now + 4.3, 4, 0.045, 'sine', 0.9, 2);
        this.tone(587.33, now + 4.5, 4, 0.03, 'sine', 0.9, 2);
        break;
      case 'dematerialize':
        this.shimmer(4200, 200, 2.2, 0.4);
        this.sweepTone(220, 60, 2.1, 0.08);
        break;
      case 'take':
        this.sweepTone(330, 660, 0.7, 0.05, 'triangle');
        this.tone(987.77, now + 0.35, 1.6, 0.035, 'sine', 0.9, 2);
        break;
      case 'drop':
        this.sweepTone(520, 240, 0.6, 0.04, 'triangle');
        break;
      case 'link':
        // A thread landing: a short rise, then two notes that agree with each other.
        this.sweepTone(196, 392, 0.8, 0.06, 'triangle');
        this.tone(587.33, now + 0.55, 2.6, 0.05, 'sine', 0.9, 2);
        this.tone(880, now + 0.75, 2.6, 0.035, 'sine', 0.9, 2);
        break;
      case 'unlink':
        this.sweepTone(440, 130, 1.1, 0.06, 'triangle');
        break;
      case 'whole':
        // Everything reaching everything: a low bloom, then the chord arrives a note at a time.
        this.sweepTone(48, 110, 3.2, 0.2);
        [220, 329.63, 493.88, 554.37, 739.99].forEach((f, i) => {
          this.tone(f, now + 0.5 + i * 0.42, 4.5, 0.05, 'sine', 0.9, 2);
        });
        break;
      case 'path':
        this.tone(880, now, 0.5, 0.02, 'sine', 0.7);
        this.tone(1174.66, now + 0.12, 0.6, 0.02, 'sine', 0.7);
        break;
      case 'listen':
        this.tone(660, now, 0.14, 0.02, 'sine', 0.3);
        this.tone(990, now + 0.1, 0.18, 0.02, 'sine', 0.3);
        break;
      case 'ui':
        this.tone(740, now, 0.08, 0.015, 'sine', 0.1);
        break;
      case 'chapter':
        // A page turning: one low breath and a single open fifth, far back.
        this.sweepTone(55, 82.4, 2.6, 0.13);
        this.tone(164.81, now + 0.25, 4.2, 0.05, 'sine', 0.9, 2);
        this.tone(246.94, now + 0.5, 4.2, 0.035, 'sine', 0.9, 2);
        break;
      case 'realize':
        // A thought arriving: three soft notes that climb and are left hanging.
        this.tone(392, now, 2.8, 0.04, 'sine', 0.9, 2);
        this.tone(493.88, now + 0.32, 2.8, 0.036, 'sine', 0.9, 2);
        this.tone(659.25, now + 0.64, 3.8, 0.034, 'sine', 0.9, 2);
        break;
      case 'ending':
        // The same three notes, resolved, over a low bloom.
        this.sweepTone(48, 98, 3.4, 0.16);
        [196, 293.66, 392, 493.88, 587.33].forEach((f, i) => {
          this.tone(f, now + 0.3 + i * 0.36, 5.2, 0.045, 'sine', 0.9, 2);
        });
        break;
    }
  }

  /**
   * Quinn's placeholder voice: a short, friendly run of tones whose contour is derived from
   * the line itself, so each line sounds the same every time. Captions carry the words.
   */
  chirp(text: string): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    let h = 0;
    for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
    const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const count = 3 + (h % 3);
    let at = ctx.currentTime + 0.02;
    for (let i = 0; i < count; i++) {
      h = (h * 1103515245 + 12345) >>> 0;
      const freq = notes[h % notes.length];
      this.tone(freq, at, 0.16, 0.028, 'sine', 0.35, 2);
      at += 0.085 + ((h >>> 8) % 40) / 1000;
    }
  }
}

/**
 * Where Quinn's voice sits for a listener: a lean of at most a third of the way to either
 * side, and a level that eases back with distance but never drops below a little over half.
 */
export function voicePlacement(ears: Point3, facing: Point3, at: Point3): { pan: number; gain: number } {
  const dx = at.x - ears.x;
  const dz = at.z - ears.z;
  const flat = Math.hypot(dx, dz);
  const f = Math.hypot(facing.x, facing.z) || 1;
  // To the listener's right is positive.
  const side = flat > 1e-6 ? (dx * (-facing.z / f) + dz * (facing.x / f)) / flat : 0;
  const pan = side * 0.33 * Math.min(1, flat / 2.5);
  const distance = Math.hypot(dx, at.y - ears.y, dz);
  const gain = Math.max(0.55, Math.min(1, 1 / (1 + 0.04 * Math.max(0, distance - 3))));
  return { pan, gain };
}
