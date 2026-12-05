import { SPEECH_INPUT } from '../profile';
/**
 * Optional spoken requests, using the browser's own speech recognition where it exists.
 *
 * Nothing here runs until the player presses the microphone control. In most browsers the
 * audio is sent to the browser maker's service to be transcribed; the interface says so
 * before the first use. No audio or transcript is kept by this application.
 */
interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionCtor = new () => RecognitionLike;

function recognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  // A build that leaves spoken requests out never touches the browser's recogniser at all.
  if (!SPEECH_INPUT) return null;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export interface SpeechHandlers {
  /** Words heard so far (not final). */
  onPartial(text: string): void;
  /** The finished request. */
  onFinal(text: string): void;
  /** Listening ended, with the reason if it failed. */
  onEnd(error: string | null): void;
}

export class SpeechInput {
  private active: RecognitionLike | null = null;

  get supported(): boolean {
    return recognitionCtor() !== null;
  }

  get listening(): boolean {
    return this.active !== null;
  }

  /** Starts listening for one request. Must be called from the player's own action. */
  start(handlers: SpeechHandlers): boolean {
    const Ctor = recognitionCtor();
    if (!Ctor || this.active) return false;
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.continuous = false;
    let final = '';
    let failure: string | null = null;
    rec.onresult = (event) => {
      let heard = '';
      for (let i = 0; i < event.results.length; i++) {
        heard += event.results[i][0].transcript;
        if (event.results[i].isFinal) final = heard;
      }
      handlers.onPartial(heard);
    };
    rec.onerror = (event) => {
      failure = event.error;
    };
    rec.onend = () => {
      this.active = null;
      if (final.trim()) handlers.onFinal(final.trim());
      handlers.onEnd(final.trim() ? null : (failure ?? 'no-speech'));
    };
    try {
      rec.start();
    } catch {
      return false;
    }
    this.active = rec;
    return true;
  }

  stop(): void {
    this.active?.stop();
  }

  cancel(): void {
    this.active?.abort();
    this.active = null;
  }
}
