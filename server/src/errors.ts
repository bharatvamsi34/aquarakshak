export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** A Sarvam spending limit was reached: 429 with Retry-After, so the app falls back and waits that long. */
export class LimitError extends HttpError {
  retryAfterMs: number;
  constructor(retryAfterMs: number, which: string) {
    super(429, `Sarvam ${which} limit reached; the app uses browser speech and the recorded voice`);
    this.retryAfterMs = retryAfterMs;
  }
}
