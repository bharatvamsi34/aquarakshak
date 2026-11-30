// Sarvam first, browser speech if Sarvam fails. A failure of the speech SERVICE (credits run out,
// rate limit, Sarvam down, our server unreachable) switches to the browser recogniser, and Sarvam is
// tried again after a short wait (retry.ts). Failures of the farmer's turn (silence, a blocked mic,
// offline) are passed through as they are.

import type { ListenFailure, ListenResult, Recognizer } from "./types.ts";
import { RetryGate } from "./retry.ts";

const SERVICE_FAILURES: ListenFailure[] = ["network", "error"];

export class FallbackRecognizer implements Recognizer {
  private primary: Recognizer;
  private backup: Recognizer;
  private gate: RetryGate;
  private onSwitch?: () => void;
  private onRecover?: () => void;
  /** The recognizer listening now: stop and abort go to it, even if the choice of recognizer changed meanwhile. */
  private listening: Recognizer | null = null;

  constructor(primary: Recognizer, backup: Recognizer, onSwitch?: () => void, opts: { now?: () => number; onRecover?: () => void } = {}) {
    this.primary = primary;
    this.backup = backup;
    this.onSwitch = onSwitch;
    this.onRecover = opts.onRecover;
    this.gate = new RetryGate(opts.now);
  }

  get kind() {
    return this.active().kind;
  }

  /** Sarvam failed and has not worked again since. */
  get degraded(): boolean {
    return this.gate.down;
  }

  private active(): Recognizer {
    if (!this.primary.available()) return this.backup;
    if (this.gate.canTry() || !this.backup.available()) return this.primary;
    return this.backup;
  }

  available(): boolean {
    return this.primary.available() || this.backup.available();
  }

  busy(): boolean {
    return this.active().busy?.() ?? false;
  }

  async listen(onInterim?: (text: string) => void): Promise<ListenResult> {
    const r = this.active();
    this.listening = r;
    const result = await r.listen(onInterim).finally(() => {
      if (this.listening === r) this.listening = null;
    });
    if (r !== this.primary) return result;
    if (result.ok) {
      if (this.gate.ok()) this.onRecover?.();
      return result;
    }
    if (SERVICE_FAILURES.includes(result.reason) && this.backup.available()) {
      if (this.gate.fail(result.retryAfterMs)) this.onSwitch?.();
      // The farmer's words were lost with the failed request: the conversation asks them to say it again,
      // and listening uses browser speech until the wait is over.
      return { ok: false, reason: "no_speech", detail: `sarvam failed (${result.detail ?? result.reason}); using browser speech` };
    }
    return result;
  }

  stop(): void {
    (this.listening ?? this.active()).stop();
  }

  abort(): void {
    (this.listening ?? this.active()).abort();
  }
}
