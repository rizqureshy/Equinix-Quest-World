interface SpokenLine {
  start: number;
  duration: number;
}

/**
 * The sound of QuestWorld. The world itself is synthesized entirely with Web Audio.
 *
 * The dormant city is a low, nearly empty bed. As the city wakes, layers are added:
 * a warm chord, a high shimmer, a slow pulse and sparse bell notes. In the Threshold,
 * before anything is loaded, there is almost nothing: a faint room tone.
 *
 * Quinn's voice is one local recording (a generated voice, see public/assets/manifest.json)
 * indexed by the exact text of each line. If it is missing, or a line has no recording,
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
  private dormantGain!: GainNode;
  private carryGain!: GainNode;
  private carryOsc!: OscillatorNode;
  private padFilter!: BiquadFilterNode;
  private volume = 0.8;
  private muted = false;
  private awake = 0;
  private nextBell = 0;
  private nextCreak = 0;
  private bellIndex = 0;
  private blankGain!: GainNode;
  private voiceBytes: ArrayBuffer | null = null;
  private voiceBuffer: AudioBuffer | null = null;
  private voiceLines = new Map<string, SpokenLine>();
  private voiceGain!: GainNode;
  private speaking: AudioBufferSourceNode | null = null;
  private voiceFailed = false;

  /**
   * Fetches Quinn's recorded voice. Safe to call before any user gesture: the file is only
   * downloaded here, and decoded once sound is allowed to start.
   */
  async preloadVoice(baseUrl: string): Promise<void> {
    try {
      const index = (await (await fetch(`${baseUrl}quinn.json`)).json()) as {
        file: string;
        lines: { text: string; start: number; duration: number }[];
      };
      const bytes = await (await fetch(`${baseUrl}${index.file}`)).arrayBuffer();
      for (const line of index.lines) this.voiceLines.set(line.text, { start: line.start, duration: line.duration });
      this.voiceBytes = bytes;
      this.decodeVoice();
    } catch {
      // No recording available: Quinn falls back to the synthesized chirp, captions carry the words.
      this.voiceFailed = true;
    }
  }

  private decodeVoice(): void {
    if (!this.ctx || !this.voiceBytes || this.voiceBuffer) return;
    const bytes = this.voiceBytes;
    this.voiceBytes = null;
    this.ctx.decodeAudioData(bytes).then(
      (buffer) => (this.voiceBuffer = buffer),
      () => (this.voiceFailed = true),
    );
  }

  /** True once Quinn's recording can be played, or once it is known that it never will be. */
  get voiceReady(): boolean {
    return this.voiceBuffer !== null || this.voiceFailed;
  }

  /**
   * Speaks a line in Quinn's recorded voice. Returns its length in seconds, or null when
   * there is no recording for this exact text (a chirp plays instead).
   */
  speak(text: string): number | null {
    const ctx = this.ctx;
    const line = this.voiceLines.get(text);
    if (!ctx || ctx.state !== 'running' || !line || !this.voiceBuffer) {
      this.chirp(text);
      return null;
    }
    this.stopSpeech();
    const source = ctx.createBufferSource();
    source.buffer = this.voiceBuffer;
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

    // Quinn's voice: close and clear, with only a little of the room.
    this.voiceGain = ctx.createGain();
    const voiceLevel = ctx.createGain();
    voiceLevel.gain.value = 0.85;
    const voiceRoom = ctx.createGain();
    voiceRoom.gain.value = 0.1;
    this.voiceGain.connect(voiceLevel).connect(this.master);
    this.voiceGain.connect(voiceRoom).connect(this.wet);
    this.decodeVoice();

    // The Threshold has its own near-silent room tone; the city's beds fade out there.
    this.blankGain = ctx.createGain();
    this.blankGain.gain.value = 0;
    this.blankGain.connect(this.dry);
    this.buildRoomTone(ctx);

    this.buildDormantBed(ctx);
    this.buildAwakeLayers(ctx);
    this.buildCarryTone(ctx);
    this.nextBell = ctx.currentTime + 4;
    this.nextCreak = ctx.currentTime + 6;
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
    node.connect(this.dry);
    if (reverbSend > 0) {
      const send = this.ctx!.createGain();
      send.gain.value = reverbSend;
      node.connect(send).connect(this.wet);
    }
  }

  /** A synthetic hall: decaying stereo noise. Gives the plaza its sense of scale. */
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

  /** The Threshold: a soft, airy nothing, so that silence does not feel like a fault. */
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

  private buildDormantBed(ctx: AudioContext): void {
    this.dormantGain = ctx.createGain();
    this.dormantGain.gain.value = 1;
    this.out(this.dormantGain, 0.3);

    // Air moving through a very large, very empty place.
    const wind = this.noise(ctx, 4);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 260;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.5;
    wind.connect(windFilter).connect(windGain).connect(this.dormantGain);
    wind.start();
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain).connect(windFilter.frequency);
    lfo.start();

    // A sub-audible presence: two low tones beating slowly against each other.
    for (const [freq, level] of [
      [55, 0.1],
      [55.4, 0.08],
      [82.4, 0.035],
    ]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(g).connect(this.dormantGain);
      osc.start();
    }
  }

  private buildAwakeLayers(ctx: AudioContext): void {
    this.awakeGain = ctx.createGain();
    this.awakeGain.gain.value = 0;
    this.out(this.awakeGain, 0.6);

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

  /**
   * Called every frame with how awake the city is (0..1), the carried thread's state, and
   * how much of the world is still the unloaded white of the Threshold (0..1).
   */
  update(awake: number, carrying: number, nearness: number, blank = 0): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    this.awake = awake;
    this.blankGain.gain.setTargetAtTime(blank, now, 0.4);
    this.awakeGain.gain.setTargetAtTime(awake, now, 0.3);
    this.dormantGain.gain.setTargetAtTime((1 - awake * 0.55) * (1 - blank), now, 0.4);
    this.padFilter.frequency.setTargetAtTime(500 + awake * 900, now, 0.5);
    this.carryGain.gain.setTargetAtTime(carrying * 0.035, now, 0.15);
    this.carryOsc.frequency.setTargetAtTime(220 + nearness * 220, now, 0.2);

    if (now >= this.nextBell) {
      if (awake > 0.6) this.bell(now);
      this.nextBell = now + 2.8 + Math.random() * 4.5;
    }
    if (now >= this.nextCreak) {
      if (awake < 0.5 && blank < 0.2) this.creak(now);
      this.nextCreak = now + 9 + Math.random() * 12;
    }
  }

  /** Sparse bell notes over the awake chord: the restrained score. */
  private bell(at: number): void {
    const scale = [440, 554.37, 659.25, 739.99, 987.77, 659.25, 880];
    this.bellIndex = (this.bellIndex + 1 + Math.floor(Math.random() * 3)) % scale.length;
    this.tone(scale[this.bellIndex], at, 2.6, 0.045 * this.awake, 'sine', 0.9, 2.01);
  }

  /** A distant structural resonance in the silent city. */
  private creak(at: number): void {
    const ctx = this.ctx!;
    const src = this.noise(ctx, 1.5);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 70 + Math.random() * 60;
    band.Q.value = 18;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.5, at + 0.4);
    g.gain.exponentialRampToValueAtTime(0.001, at + 3.2);
    src.connect(band).connect(g);
    this.out(g, 0.9);
    src.start(at);
    src.stop(at + 3.4);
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

  /** One-shot sounds for named moments. Unknown names are ignored. */
  play(moment: string): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    switch (moment) {
      case 'arrive':
        this.sweepTone(90, 240, 2.4, 0.07);
        this.tone(659.25, now + 1.1, 3, 0.03, 'sine', 0.9, 2);
        break;
      case 'focus':
        this.tone(1320, now, 0.12, 0.012, 'sine', 0.3);
        break;
      case 'load':
        // The world arriving: a long breath in, a low swell, and one clear note when it lands.
        this.sweepTone(60, 180, 5.5, 0.1);
        this.sweepTone(1800, 420, 4.5, 0.012, 'triangle');
        this.tone(329.63, now + 4.6, 5, 0.04, 'sine', 0.9, 2);
        this.tone(493.88, now + 5.0, 5, 0.03, 'sine', 0.9, 2);
        break;
      case 'take':
        this.sweepTone(330, 660, 0.7, 0.05, 'triangle');
        this.tone(987.77, now + 0.35, 1.6, 0.035, 'sine', 0.9, 2);
        break;
      case 'drop':
        this.sweepTone(520, 240, 0.6, 0.04, 'triangle');
        break;
      case 'connect':
        // A low bloom, then the chord arrives a note at a time.
        this.sweepTone(48, 110, 3.2, 0.2);
        [220, 329.63, 493.88, 554.37, 739.99].forEach((f, i) => {
          this.tone(f, now + 0.5 + i * 0.42, 4.5, 0.05, 'sine', 0.9, 2);
        });
        break;
      case 'ring':
        this.tone(110, now, 5, 0.12, 'sine', 0.9, 1.5);
        this.tone(1479.98, now + 0.2, 4, 0.02, 'sine', 0.9);
        break;
      case 'release':
        this.sweepTone(440, 70, 2.8, 0.08);
        break;
      case 'path':
        this.tone(880, now, 0.5, 0.02, 'sine', 0.7);
        this.tone(1174.66, now + 0.12, 0.6, 0.02, 'sine', 0.7);
        break;
      case 'ui':
        this.tone(740, now, 0.08, 0.015, 'sine', 0.1);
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
