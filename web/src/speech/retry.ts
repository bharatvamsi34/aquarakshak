// When Sarvam fails, wait a little, then try it again. Each failure in a row doubles the wait (30 s, 1 min,
// 2 min, up to 5 min), so a short outage heals by itself and a long one (credits run out) costs few requests.

export const RETRY_FIRST_MS = 30_000;
export const RETRY_MAX_MS = 5 * 60_000;

export class RetryGate {
  private downSince: number | null = null;
  private waitMs = RETRY_FIRST_MS;
  private serverWaitMs = 0;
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
    return this.downSince === null || this.now() - this.downSince >= Math.max(this.waitMs, this.serverWaitMs);
  }

  /** Record a failure. `retryAfterMs`: how long the server said to wait (a spending limit, e.g. until
   *  midnight for the daily cap); never try before that. True if Sarvam was working until now. */
  fail(retryAfterMs = 0): boolean {
    const first = this.downSince === null;
    if (!first) this.waitMs = Math.min(this.waitMs * 2, RETRY_MAX_MS);
    this.serverWaitMs = retryAfterMs;
    this.downSince = this.now();
    return first;
  }

  /** Record a success. True if Sarvam was down and is back. */
  ok(): boolean {
    const back = this.downSince !== null;
    this.downSince = null;
    this.waitMs = RETRY_FIRST_MS;
    this.serverWaitMs = 0;
    return back;
  }
}

/** The server's Retry-After header (seconds) in milliseconds; 0 if absent. */
export function retryAfterMs(res: Response): number {
  const s = Number(res.headers.get("retry-after"));
  return Number.isFinite(s) && s > 0 ? s * 1000 : 0;
}
