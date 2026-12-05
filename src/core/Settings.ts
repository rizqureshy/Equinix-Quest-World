export interface SettingsData {
  /** Master volume, 0 to 1. */
  volume: number;
  muted: boolean;
  /** Calms flow, drift, pulses and guided camera turns. */
  reducedMotion: boolean;
  largeCaptions: boolean;
  /** Quinn stays back and offers nothing unprompted. */
  quinnQuiet: boolean;
  /** The player has agreed to spoken requests through the browser's speech recognition. */
  voiceInput: boolean;
  /** The world may raise and lower the view to frame what has arrived. */
  autoView: boolean;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEY = 'questworld.settings.v1';

export const defaultSettings = (prefersReducedMotion = false): SettingsData => ({
  volume: 0.8,
  muted: false,
  reducedMotion: prefersReducedMotion,
  largeCaptions: false,
  quinnQuiet: false,
  voiceInput: false,
  autoView: true,
});

/**
 * Player preferences. They stay in the browser (localStorage). The only other thing kept
 * there is the player's place in one unfinished quest (see VisitStore), so that a reload
 * does not lose it. No identity, telemetry or anything the player typed or said is stored.
 */
export class Settings {
  private data: SettingsData;
  private listeners = new Set<(data: SettingsData, changed: keyof SettingsData) => void>();

  constructor(
    private storage: StorageLike | null,
    prefersReducedMotion = false,
  ) {
    this.data = defaultSettings(prefersReducedMotion);
    try {
      const raw = storage?.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<SettingsData>;
        for (const key of Object.keys(this.data) as (keyof SettingsData)[]) {
          if (typeof saved[key] === typeof this.data[key]) {
            (this.data as unknown as Record<string, unknown>)[key] = saved[key];
          }
        }
      }
    } catch {
      // Unreadable or blocked storage: fall back to defaults.
    }
    this.data.volume = Math.min(1, Math.max(0, this.data.volume));
  }

  get<K extends keyof SettingsData>(key: K): SettingsData[K] {
    return this.data[key];
  }

  set<K extends keyof SettingsData>(key: K, value: SettingsData[K]): void {
    if (this.data[key] === value) return;
    this.data[key] = value;
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Storage may be unavailable (private mode, policy). Preferences then last for the session.
    }
    for (const listener of [...this.listeners]) listener(this.data, key);
  }

  onChange(listener: (data: SettingsData, changed: keyof SettingsData) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
