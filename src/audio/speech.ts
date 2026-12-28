/** Reading aloud with the voices of the device. An online voice is never used: the text would leave the browser. */

const RATE = 0.9;

/** The device's own voice for a language (its primary subtag, `de` of `de-AT`), else null. */
export function pickVoice<V extends { lang: string; localService: boolean }>(voices: V[], lang: string): V | null {
  const primary = lang.toLowerCase().split('-')[0];
  return voices.find((v) => v.localService && v.lang.toLowerCase().replace('_', '-').startsWith(primary)) ?? null;
}

class Speech {
  private voices: SpeechSynthesisVoice[] = [];
  private listeners = new Set<() => void>();
  private synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;

  constructor() {
    if (!this.synth) return;
    const load = () => {
      this.voices = this.synth!.getVoices();
      this.listeners.forEach((l) => l());
    };
    load();
    this.synth.addEventListener('voiceschanged', load);
  }

  /** Called when the voices change (browsers load them late); returns the unsubscribe. */
  onVoices(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  available(lang: string): boolean {
    return !!pickVoice(this.voices, lang);
  }

  /** Queues a line after the ones still being read. */
  say(text: string, lang: string): void {
    const voice = pickVoice(this.voices, lang);
    if (!this.synth || !voice || !text.trim()) return;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = RATE;
    this.synth.speak(u);
  }

  stop(): void {
    this.synth?.cancel();
  }
}

export const speech = new Speech();
