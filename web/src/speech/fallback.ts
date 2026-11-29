// Sarvam first, browser speech if Sarvam fails. A failure of the speech SERVICE (credits run out,
// rate limit, Sarvam down, our server unreachable) switches to the browser recogniser for the rest of
// the session. Failures of the farmer's turn (silence, a blocked mic, offline) are passed through as they are.

import type { ListenFailure, ListenResult, Recognizer } from "./types.ts";

const SERVICE_FAILURES: ListenFailure[] = ["network", "error"];

export class FallbackRecognizer implements Recognizer {
  private primary: Recognizer;
  private backup: Recognizer;
  private switched = false;
  private onSwitch?: () => void;

  constructor(primary: Recognizer, backup: Recognizer, onSwitch?: () => void) {
    this.primary = primary;
    this.backup = backup;
    this.onSwitch = onSwitch;
  }

  get kind() {
    return this.active().kind;
  }

  get degraded(): boolean {
    return this.switched;
  }

  private active(): Recognizer {
    return this.switched || !this.primary.available() ? this.backup : this.primary;
  }

  available(): boolean {
    return this.primary.available() || this.backup.available();
  }

  busy(): boolean {
    return this.active().busy?.() ?? false;
  }

  async listen(onInterim?: (text: string) => void): Promise<ListenResult> {
    const r = this.active();
    const result = await r.listen(onInterim);
    if (r === this.primary && !result.ok && SERVICE_FAILURES.includes(result.reason) && this.backup.available()) {
      this.switched = true;
      this.onSwitch?.();
      // The farmer's words were lost with the failed request: the conversation asks them to say it again,
      // and the next listen uses browser speech.
      return { ok: false, reason: "no_speech", detail: `sarvam failed (${result.detail ?? result.reason}); switched to browser speech` };
    }
    return result;
  }

  stop(): void {
    this.active().stop();
  }

  abort(): void {
    this.active().abort();
  }
}
