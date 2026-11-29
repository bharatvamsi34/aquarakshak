// The screen is kept on while the app listens or speaks, and released when it is idle.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ScreenAwake, type WakeEnv } from "./wakeLock.ts";

function fakeEnv() {
  const log: string[] = [];
  let visibility = "visible";
  const listeners = new Set<() => void>();
  const sentinels: Array<{ released: boolean; release(): Promise<void> }> = [];
  const env: WakeEnv = {
    wakeLock: {
      async request() {
        log.push("request");
        const s = { released: false, async release() { s.released = true; log.push("release"); } };
        sentinels.push(s);
        return s;
      },
    },
    doc: {
      get visibilityState() { return visibility; },
      addEventListener: (_t, fn) => listeners.add(fn),
      removeEventListener: (_t, fn) => listeners.delete(fn),
    },
  };
  /** The screen turns off (the browser drops the lock) and on again. */
  const screenOffOn = async () => {
    visibility = "hidden";
    for (const s of sentinels) s.released = true;
    listeners.forEach((l) => l());
    visibility = "visible";
    listeners.forEach((l) => l());
    await new Promise((r) => setImmediate(r));
  };
  return { env, log, screenOffOn, listeners };
}
const tick = () => new Promise((r) => setImmediate(r));

test("the wake lock is taken while listening or speaking and released when idle", async () => {
  const f = fakeEnv();
  const a = new ScreenAwake(f.env);
  a.set(true); // listening
  await tick();
  assert.equal(a.held, true);
  a.set(true); // speaking: no second request
  await tick();
  assert.deepEqual(f.log, ["request"]);
  a.set(false); // idle
  await tick();
  assert.equal(a.held, false);
  assert.deepEqual(f.log, ["request", "release"]);
});

test("after the screen turns off and on mid-turn, the lock is taken again; not when idle", async () => {
  const f = fakeEnv();
  const a = new ScreenAwake(f.env);
  a.set(true);
  await tick();
  await f.screenOffOn();
  assert.equal(a.held, true);
  assert.equal(f.log.filter((x) => x === "request").length, 2);
  a.set(false);
  await tick();
  await f.screenOffOn();
  assert.equal(f.log.filter((x) => x === "request").length, 2, "idle: not taken again");
  a.dispose();
  assert.equal(f.listeners.size, 0);
});

test("going idle before the lock arrives releases it at once", async () => {
  const f = fakeEnv();
  const a = new ScreenAwake(f.env);
  a.set(true);
  a.set(false);
  await tick();
  await tick();
  assert.equal(a.held, false);
  assert.deepEqual(f.log, ["request", "release"]);
});

test("without the Wake Lock API, or when it is refused, nothing breaks", async () => {
  const none = new ScreenAwake({});
  assert.equal(none.supported, false);
  none.set(true);
  none.set(false);
  const refused = new ScreenAwake({ wakeLock: { request: async () => { throw new Error("NotAllowedError"); } } });
  refused.set(true);
  await tick();
  assert.equal(refused.held, false);
});
