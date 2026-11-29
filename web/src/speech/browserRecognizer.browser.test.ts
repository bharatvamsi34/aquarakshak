// The M0 findings, checked against a fake SpeechRecognition with mocked timers (no browser needed).
import { test, mock, beforeEach } from "node:test";
import assert from "node:assert/strict";

type Handler<T> = ((e: T) => void) | null;
class FakeSR {
  static last: FakeSR | null = null;
  static created = 0;
  continuous = false;
  lang = "";
  interimResults = false;
  maxAlternatives = 1;
  stopped = false;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: Handler<{ error: string }> = null;
  onresult: Handler<{ resultIndex: number; results: unknown }> = null;
  constructor() {
    FakeSR.last = this;
    FakeSR.created++;
  }
  start() {
    queueMicrotask(() => this.onstart?.());
  }
  stop() {
    this.stopped = true;
    queueMicrotask(() => this.onend?.());
  }
  abort() {
    this.onerror?.({ error: "aborted" });
    queueMicrotask(() => this.onend?.());
  }
  say(text: string, isFinal = true) {
    this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] });
  }
  fail(error: string) {
    this.onerror?.({ error });
    this.stopped = true;
    queueMicrotask(() => this.onend?.());
  }
}

const env = { onLine: true, permission: "granted", ua: "Mozilla/5.0 (Windows NT 10.0) Chrome/158", brave: false };
const g = globalThis as Record<string, unknown>;
g.window = globalThis;
g.webkitSpeechRecognition = FakeSR;
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    get onLine() { return env.onLine; },
    get userAgent() { return env.ua; },
    get brave() { return env.brave ? { isBrave: async () => true } : undefined; },
    permissions: { query: async () => ({ state: env.permission }) },
  },
});

const { BrowserRecognizer, PAUSE_MS } = await import("./browserRecognizer.ts");
const flush = () => new Promise<void>((r) => setImmediate(r));

beforeEach(() => {
  env.onLine = true;
  env.permission = "granted";
  env.ua = "Mozilla/5.0 (Windows NT 10.0) Chrome/158";
  env.brave = false;
  FakeSR.last = null;
});

test("desktop: a 2-second pause no longer ends the answer (M0 card E5)", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const r = new BrowserRecognizer();
    assert.equal(r.continuous, true);
    const p = r.listen();
    await flush();
    await flush();
    const sr = FakeSR.last!;
    assert.equal(sr.continuous, true);
    sr.say("రెండో చెరువులో");
    mock.timers.tick(2000); // farmer pauses for two seconds
    assert.equal(sr.stopped, false, "still listening after a 2 s pause");
    sr.say("రొయ్యలు మేత తినడం లేదు");
    mock.timers.tick(PAUSE_MS + 10);
    assert.equal(sr.stopped, true, "ends after the pause timeout");
    await flush();
    assert.deepEqual(await p, { ok: true, text: "రెండో చెరువులో రొయ్యలు మేత తినడం లేదు" });
    assert.equal(r.phase, "idle");
  } finally {
    mock.timers.reset();
  }
});

test("Android keeps single-phrase mode", () => {
  env.ua = "Mozilla/5.0 (Linux; Android 10; K) Chrome/158 Mobile";
  assert.equal(new BrowserRecognizer().continuous, false);
});

test("taps while the mic is starting are ignored and never wedge it (M0 card H5)", async () => {
  const r = new BrowserRecognizer();
  const p1 = r.listen();
  assert.equal(r.busy(), true);
  assert.deepEqual(await r.listen(), { ok: false, reason: "busy" }, "second tap ignored");
  r.stop(); // tap to stop while still starting
  await flush();
  await flush();
  await flush();
  const res = await p1;
  assert.equal(res.ok, false);
  assert.equal(r.phase, "idle");
  // the next tap works normally
  const p2 = r.listen();
  await flush();
  await flush();
  FakeSR.last!.say("అవును");
  FakeSR.last!.stop();
  assert.deepEqual(await p2, { ok: true, text: "అవును" });
});

test("offline is reported before listening", async () => {
  env.onLine = false;
  assert.deepEqual(await new BrowserRecognizer().listen(), { ok: false, reason: "offline" });
});

test("Android airplane mode ('aborted' we did not ask for) is not ignored (M0 card H3)", async () => {
  const r = new BrowserRecognizer({ continuous: false });
  const p = r.listen();
  await flush();
  await flush();
  env.onLine = false;
  FakeSR.last!.fail("aborted");
  assert.deepEqual(await p, { ok: false, reason: "offline", detail: "aborted" });
});

test("a blocked mic is reported, both up front and after an empty result (M0 card H2)", async () => {
  env.permission = "denied";
  assert.deepEqual(await new BrowserRecognizer().listen(), { ok: false, reason: "not_allowed" });
  env.permission = "granted";
  const r = new BrowserRecognizer({ continuous: false });
  const p = r.listen();
  await flush();
  await flush();
  env.permission = "denied"; // Android: blocked mid-way, recognition just ends with nothing
  FakeSR.last!.stop();
  assert.deepEqual(await p, { ok: false, reason: "not_allowed" });
});

test("our own abort is not mistaken for a network failure", async () => {
  const r = new BrowserRecognizer({ continuous: false });
  const p = r.listen();
  await flush();
  await flush();
  r.abort();
  assert.deepEqual(await p, { ok: false, reason: "aborted" });
});

// ---- Brave has the API but cannot listen (live test, 29 Nov: it kept saying "could not hear") ----

test("Brave: reported as unable to listen, never as 'could not hear you'", async () => {
  env.brave = true;
  const r = new BrowserRecognizer();
  assert.equal(r.available(), false);
  const before = FakeSR.created;
  assert.deepEqual(await r.listen(), { ok: false, reason: "unavailable", detail: "brave" });
  assert.equal(FakeSR.created, before, "recognition is not even started");
});

test("any browser whose recognition ends at once twice in a row is reported as unable to listen", async () => {
  const r = new BrowserRecognizer({ continuous: false });
  const endAtOnce = async () => {
    const p = r.listen();
    await flush();
    await flush();
    FakeSR.last!.stop(); // ended by the browser itself, nothing heard, no error
    return p;
  };
  assert.equal((await endAtOnce()).reason, "no_speech");
  assert.deepEqual(await endAtOnce(), { ok: false, reason: "unavailable", detail: "ends at once" });
  assert.equal(r.available(), false);
});

test("a real answer resets the count: one quick end does not mark the browser as unable", async () => {
  const r = new BrowserRecognizer({ continuous: false });
  let p = r.listen();
  await flush();
  await flush();
  FakeSR.last!.stop();
  await p;
  p = r.listen();
  await flush();
  await flush();
  FakeSR.last!.say("అవును");
  FakeSR.last!.stop();
  assert.deepEqual(await p, { ok: true, text: "అవును" });
  p = r.listen();
  await flush();
  await flush();
  FakeSR.last!.stop();
  assert.equal(((await p) as { reason: string }).reason, "no_speech");
  assert.equal(r.available(), true);
});
