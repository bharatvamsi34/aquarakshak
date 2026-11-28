// Speaks our Lines. Order of preference, per line:
//   1. pre-recorded Telugu clips, when every piece of the line has one (works on any laptop, no key)
//   2. the device's Telugu voice (Android Chrome has one; Windows usually does not)
//   3. whatever clips exist for the line (numbers, units, pond names), skipping free text
//   4. silence: the screen always shows the Telugu text with its English gloss
// The server provider (Sarvam, M6) plugs in as another Speaker.

import { CLIPS, type Line } from "../../../shared/speech/lines.ts";
import type { Speaker, VoiceMode } from "./types.ts";

export interface ClipManifest {
  clips: Record<string, string>; // clip id → file name under /audio/te/
}

export async function loadManifest(): Promise<ClipManifest> {
  try {
    const res = await fetch("/audio/te/manifest.json", { cache: "no-cache" });
    if (!res.ok) return { clips: {} };
    const m = (await res.json()) as ClipManifest;
    return m && typeof m.clips === "object" ? m : { clips: {} };
  } catch {
    return { clips: {} };
  }
}

const isPunct = (s: string) => /^[\s?.,!:;]*$/.test(s);

export function teluguVoice(): SpeechSynthesisVoice | null {
  if (!("speechSynthesis" in window)) return null;
  return speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().replace("_", "-").startsWith("te")) ?? null;
}

export class LocalSpeaker implements Speaker {
  private manifest: ClipManifest;
  private audio: HTMLAudioElement | null = null;
  private cancelled = false;

  constructor(manifest: ClipManifest) {
    this.manifest = manifest;
    if ("speechSynthesis" in window) speechSynthesis.getVoices(); // start loading voices early
  }

  private has(id: string | undefined) {
    return !!id && !!this.manifest.clips[id];
  }

  private fullyRecorded(l: Line) {
    return l.parts.every((p) => this.has(p.clip) || isPunct(p.te));
  }

  /** Overall: all fixed clips recorded, else device voice, else some clips, else none. */
  mode(): VoiceMode {
    const ids = [...CLIPS.keys()];
    const have = ids.filter((id) => this.has(id)).length;
    if (have === ids.length) return "clips";
    if (teluguVoice()) return "device";
    if (have > 0) return "partial-clips";
    return "none";
  }

  coverage(): { have: number; total: number } {
    const ids = [...CLIPS.keys()];
    return { have: ids.filter((id) => this.has(id)).length, total: ids.length };
  }

  /** How this line will sound: used to label it on screen. */
  howFor(l: Line): VoiceMode {
    if (this.fullyRecorded(l)) return "clips";
    if (teluguVoice()) return "device";
    if (l.parts.some((p) => this.has(p.clip))) return "partial-clips";
    return "none";
  }

  async speak(lines: Line[]): Promise<void> {
    this.cancelled = false;
    for (const l of lines) {
      if (this.cancelled) return;
      const how = this.howFor(l);
      if (how === "clips" || how === "partial-clips") {
        for (const p of l.parts) {
          if (this.cancelled) return;
          if (this.has(p.clip)) await this.play(`/audio/te/${this.manifest.clips[p.clip!]}`);
        }
      } else if (how === "device") {
        await this.say(l.parts.map((p) => p.te).join(" "));
      }
    }
  }

  stop(): void {
    this.cancelled = true;
    this.audio?.pause();
    this.audio = null;
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }

  private play(src: string): Promise<void> {
    return new Promise((resolve) => {
      const a = new Audio(src);
      this.audio = a;
      a.onended = () => resolve();
      a.onerror = () => resolve(); // a missing clip must never stop the conversation
      a.play().catch(() => resolve());
    });
  }

  private say(text: string): Promise<void> {
    const voice = teluguVoice();
    if (!voice) return Promise.resolve();
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "te-IN";
      u.voice = voice;
      u.rate = 0.95;
      const done = () => {
        window.clearTimeout(guard);
        resolve();
      };
      // Chrome sometimes never fires onend: don't hang the conversation.
      const guard = window.setTimeout(done, 1500 + text.length * 120);
      u.onend = done;
      u.onerror = done;
      speechSynthesis.speak(u);
    });
  }
}
