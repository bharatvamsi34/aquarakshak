// Web Speech API recognition, lang te-IN. Rules from M0 testing (spikes/m0-speech/RESULTS.md):
//  - use only the top result (alternatives held 2.08 / 2.0 for "2.8")
//  - an empty result is a failed turn, not an answer
//  - Chrome gives no clear error when offline or when the mic is blocked: check those ourselves
//  - rapid taps can wedge the recogniser: one instance at a time, ignore taps while starting/stopping

import type { ListenResult, Recognizer } from "./types.ts";

type SR = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
};

const Ctor = (): (new () => SR) | null => {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

async function micBlocked(): Promise<boolean> {
  try {
    const st = await navigator.permissions?.query({ name: "microphone" as PermissionName });
    return st?.state === "denied";
  } catch {
    return false; // not supported: let recognition report it
  }
}

export class BrowserRecognizer implements Recognizer {
  readonly kind = "browser" as const;
  private rec: SR | null = null;
  private busy = false;

  available(): boolean {
    return Ctor() !== null;
  }

  async listen(onInterim?: (text: string) => void): Promise<ListenResult> {
    const C = Ctor();
    if (!C) return { ok: false, reason: "unavailable" };
    if (this.busy) return { ok: false, reason: "busy" };
    if (!navigator.onLine) return { ok: false, reason: "offline" };
    if (await micBlocked()) return { ok: false, reason: "not_allowed" };

    this.busy = true;
    return new Promise<ListenResult>((resolve) => {
      const rec = new C();
      this.rec = rec;
      rec.lang = "te-IN";
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.continuous = false;
      let finalText = "";
      let interim = "";
      let error: string | null = null;
      const guard = window.setTimeout(() => rec.stop(), 15_000);

      rec.onresult = (e) => {
        interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText = `${finalText} ${r[0].transcript}`.trim();
          else interim += r[0].transcript;
        }
        onInterim?.((finalText + " " + interim).trim());
      };
      rec.onerror = (e) => {
        error = e.error;
      };
      rec.onend = () => {
        window.clearTimeout(guard);
        this.rec = null;
        this.busy = false;
        // "stop" keeps a partial phrase that never became final
        const text = (finalText || interim).trim();
        if (text) return resolve({ ok: true, text });
        if (error === "not-allowed" || error === "service-not-allowed" || error === "audio-capture") return resolve({ ok: false, reason: "not_allowed", detail: error });
        if (error === "network") return resolve({ ok: false, reason: navigator.onLine ? "network" : "offline", detail: error });
        if (error === "aborted") return resolve({ ok: false, reason: "aborted" });
        if (!navigator.onLine) return resolve({ ok: false, reason: "offline" });
        resolve({ ok: false, reason: "no_speech", detail: error ?? undefined });
      };
      try {
        rec.start();
      } catch (err) {
        window.clearTimeout(guard);
        this.rec = null;
        this.busy = false;
        resolve({ ok: false, reason: "error", detail: err instanceof Error ? err.message : String(err) });
      }
    });
  }

  stop(): void {
    this.rec?.stop();
  }

  abort(): void {
    this.rec?.abort();
  }
}
