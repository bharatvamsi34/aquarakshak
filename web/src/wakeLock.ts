// Keep the phone screen on while the app is listening or speaking. With the screen off, Android pauses the
// page: speech stops mid-sentence and the microphone closes. Released as soon as the app is idle, so the
// phone sleeps normally otherwise. Where the Screen Wake Lock API is missing, nothing happens.

interface Sentinel {
  released: boolean;
  release(): Promise<void>;
  addEventListener?(type: "release", fn: () => void): void;
}
interface WakeLockApi {
  request(type: "screen"): Promise<Sentinel>;
}
export interface WakeEnv {
  wakeLock?: WakeLockApi;
  doc?: { visibilityState: string; addEventListener(t: "visibilitychange", fn: () => void): void; removeEventListener(t: "visibilitychange", fn: () => void): void };
}

const browserEnv = (): WakeEnv => ({
  wakeLock: typeof navigator !== "undefined" ? (navigator as { wakeLock?: WakeLockApi }).wakeLock : undefined,
  doc: typeof document !== "undefined" ? document : undefined,
});

export class ScreenAwake {
  private env: WakeEnv;
  private wanted = false;
  private sentinel: Sentinel | null = null;
  private requesting: Promise<void> | null = null;
  private onVisible = () => {
    // the browser drops the lock when the page is hidden; take it again when the screen comes back
    if (this.wanted && this.env.doc?.visibilityState === "visible") void this.take();
  };

  constructor(env: WakeEnv = browserEnv()) {
    this.env = env;
    env.doc?.addEventListener("visibilitychange", this.onVisible);
  }

  get supported(): boolean {
    return !!this.env.wakeLock;
  }

  get held(): boolean {
    return !!this.sentinel && !this.sentinel.released;
  }

  /** Keep the screen on (listening or speaking) or let it sleep (idle). */
  set(on: boolean): void {
    this.wanted = on;
    if (on) void this.take();
    else void this.drop();
  }

  private async take(): Promise<void> {
    if (!this.env.wakeLock || this.held) return;
    if (this.requesting) return this.requesting;
    this.requesting = (async () => {
      try {
        const s = await this.env.wakeLock!.request("screen");
        if (!this.wanted) await s.release(); // idle again before the lock arrived
        else this.sentinel = s;
      } catch {
        // refused (battery saver, page not visible): speech still works, the screen may just sleep
      } finally {
        this.requesting = null;
      }
    })();
    return this.requesting;
  }

  private async drop(): Promise<void> {
    if (this.requesting) await this.requesting;
    const s = this.sentinel;
    this.sentinel = null;
    if (s && !s.released) await s.release().catch(() => {});
  }

  dispose(): void {
    this.wanted = false;
    this.env.doc?.removeEventListener("visibilitychange", this.onVisible);
    void this.drop();
  }
}
