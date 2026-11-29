// When Sarvam fails, wait a little, then try it again. Each failure in a row doubles the wait (30 s, 1 min,
// 2 min, up to 5 min), so a short outage heals by itself and a long one (credits run out) costs few requests.

export const RETRY_FIRST_MS = 30_000;
export const RETRY_MAX_MS = 5 * 60_000;

export class RetryGate {
  private downSince: number | null = null;
  private waitMs = RETRY_FIRST_MS;
  private now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** Sarvam failed and has not worked again since. */
  get down(): boolean {
    return this.downSince !== null;
  }

  /** May Sarvam be tried now? */
  canTry(): boolean {
    return this.downSince === null || this.now() - this.downSince >= this.waitMs;
  }

  /** Record a failure. True if Sarvam was working until now. */
  fail(): boolean {
    const first = this.downSince === null;
    if (!first) this.waitMs = Math.min(this.waitMs * 2, RETRY_MAX_MS);
    this.downSince = this.now();
    return first;
  }

  /** Record a success. True if Sarvam was down and is back. */
  ok(): boolean {
    const back = this.downSince !== null;
    this.downSince = null;
    this.waitMs = RETRY_FIRST_MS;
    return back;
  }
}
