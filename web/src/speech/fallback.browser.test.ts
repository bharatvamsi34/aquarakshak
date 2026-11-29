// When Sarvam fails or the credits run out, the app falls back to browser speech and the recorded
// clips, without breaking. Sarvam, the network and audio playback are faked; no key or browser needed.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { CLIPS, L, line, heardReading, techReadback } from "../../../shared/speech/lines.ts";
import type { ListenResult, Recognizer } from "./types.ts";

// ---- fake browser globals ----
const played: string[] = [];
class FakeAudio {
  src: string;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(src: string) {
    this.src = src;
  }
  play() {
    played.push(this.src);
    queueMicrotask(() => this.onended?.());
    return Promise.resolve();
  }
  pause() {}
}
const g = globalThis as Record<string, unknown>;
g.window = globalThis;
g.Audio = FakeAudio;
Object.defineProperty(globalThis, "navigator", { configurable: true, value: { onLine: true, userAgent: "test" } });
URL.createObjectURL = () => "blob:sarvam-audio";
URL.revokeObjectURL = () => {};

let fetchCalls = 0;
let fetchImpl: () => Promise<Response> = async () => new Response("{}", { status: 500 });
g.fetch = async () => {
  fetchCalls++;
  return fetchImpl();
};

const { SarvamSpeaker, SarvamRecognizer } = await import("./sarvam.ts");
const { LocalSpeaker } = await import("./speaker.ts");
const { FallbackRecognizer } = await import("./fallback.ts");
const { RETRY_FIRST_MS, RETRY_MAX_MS } = await import("./retry.ts");
const { MAX_TTS_CHARS } = await import("../../../shared/speech/limits.ts");

// all 121 clips are recorded (as shipped)
const manifest = { clips: Object.fromEntries([...CLIPS.keys()].map((id) => [id, `${id}.mp3`])) };
const LOW_OXYGEN = line(L.doLow);
const TWO_POINT_EIGHT = heardReading("do", 2.8);

beforeEach(() => {
  played.length = 0;
  fetchCalls = 0;
});

// A line the clips cannot cover: the farmer's own words read back (After the call).
const FARMER_WORDS = techReadback("ఏరేటర్ రాత్రంతా నడపండి");
const OK_AUDIO = async () => new Response(new Uint8Array([0x49, 0x44, 0x33]), { status: 200, headers: { "content-type": "audio/mpeg" } });

test("speaking: lines the clips cover never call Sarvam, even with a key", async () => {
  fetchImpl = OK_AUDIO;
  const s = new SarvamSpeaker(new LocalSpeaker(manifest));
  await s.speak([LOW_OXYGEN, TWO_POINT_EIGHT, line(L.qSave)]);
  assert.equal(fetchCalls, 0, "no server call, no credits");
  assert.deepEqual(played, [
    "/audio/te/do_low.mp3",
    "/audio/te/param_do.mp3", "/audio/te/n2.mp3", "/audio/te/point.mp3", "/audio/te/n8.mp3", "/audio/te/i_heard.mp3",
    "/audio/te/q_save.mp3",
  ]);
  assert.equal(s.mode(), "clips");
});

test("speaking: the farmer's own words, which have no clip, are spoken by Sarvam", async () => {
  fetchImpl = OK_AUDIO;
  const s = new SarvamSpeaker(new LocalSpeaker(manifest));
  await s.speak([FARMER_WORDS]);
  assert.equal(fetchCalls, 1);
  assert.deepEqual(played, ["blob:sarvam-audio"]);
  assert.equal(s.degraded, false);
});

for (const [name, impl] of [
  ["credits run out (402)", async () => new Response(JSON.stringify({ error: "Sarvam /text-to-speech failed (402 insufficient_quota_error)" }), { status: 402 })],
  ["rate limited (429)", async () => new Response("{}", { status: 429 })],
  ["Sarvam down (502)", async () => new Response("{}", { status: 502 })],
  ["network unreachable", async () => { throw new TypeError("Failed to fetch"); }],
] as Array<[string, () => Promise<Response>]>) {
  test(`speaking: ${name} → the clips the line has, and Sarvam is not retried line by line`, async () => {
    fetchImpl = impl;
    let failed = 0;
    const s = new SarvamSpeaker(new LocalSpeaker(manifest), () => failed++);
    await s.speak([FARMER_WORDS, FARMER_WORDS]);
    assert.equal(fetchCalls, 1, "one failed request, then no more Sarvam calls");
    assert.equal(failed, 1);
    assert.equal(s.degraded, true);
    // the recorded pieces of the line still play: "you said" ... "correct?"
    assert.deepEqual(played, ["/audio/te/you_said_to_me.mp3", "/audio/te/correct_q.mp3", "/audio/te/you_said_to_me.mp3", "/audio/te/correct_q.mp3"]);
    played.length = 0;
    await s.speak([LOW_OXYGEN]);
    assert.deepEqual(played, ["/audio/te/do_low.mp3"], "fixed lines are unaffected");
  });
}

test("listening: Sarvam's server-side failures are reported as service failures", async () => {
  const r = new SarvamRecognizer();
  fetchImpl = async () => new Response("{}", { status: 402 });
  assert.deepEqual(await r.transcribe(new Blob([new Uint8Array(500)], { type: "audio/webm" })), { ok: false, reason: "network", detail: "server 402" });
  fetchImpl = async () => { throw new TypeError("Failed to fetch"); };
  assert.equal((await r.transcribe(new Blob([new Uint8Array(500)]))).ok, false);
  fetchImpl = async () => new Response(JSON.stringify({ text: "ఆక్సిజన్ 2.8" }), { status: 200 });
  assert.deepEqual(await r.transcribe(new Blob([new Uint8Array(500)])), { ok: true, text: "ఆక్సిజన్ 2.8" });
});

class FakeRecognizer implements Recognizer {
  kind: "browser" | "sarvam";
  results: ListenResult[];
  calls = 0;
  constructor(kind: "browser" | "sarvam", results: ListenResult[]) {
    this.kind = kind;
    this.results = results;
  }
  available() { return true; }
  async listen() { return this.results[Math.min(this.calls++, this.results.length - 1)]; }
  stop() {}
  abort() {}
}

test("listening: Sarvam failing (e.g. credits run out) switches to browser speech; the farmer is asked again", async () => {
  const sarvam = new FakeRecognizer("sarvam", [{ ok: false, reason: "network", detail: "server 402" }]);
  const browser = new FakeRecognizer("browser", [{ ok: true, text: "అవును" }]);
  let switched = 0;
  const r = new FallbackRecognizer(sarvam, browser, () => switched++);
  assert.equal(r.kind, "sarvam");
  const first = await r.listen();
  assert.equal(first.ok, false);
  assert.equal(!first.ok && first.reason, "no_speech", "the conversation says 'please say it again', it does not stop");
  assert.equal(switched, 1);
  assert.equal(r.kind, "browser");
  assert.deepEqual(await r.listen(), { ok: true, text: "అవును" });
  assert.deepEqual(await r.listen(), { ok: true, text: "అవును" });
  assert.equal(sarvam.calls, 1, "Sarvam is not tried again");
});

test("listening: the farmer's own failures (silence, blocked mic, offline) do not switch providers", async () => {
  for (const reason of ["no_speech", "not_allowed", "offline", "aborted", "busy"] as const) {
    const sarvam = new FakeRecognizer("sarvam", [{ ok: false, reason }]);
    const browser = new FakeRecognizer("browser", [{ ok: true, text: "x" }]);
    const r = new FallbackRecognizer(sarvam, browser);
    assert.deepEqual(await r.listen(), { ok: false, reason });
    assert.equal(r.degraded, false, reason);
    assert.equal(browser.calls, 0, reason);
  }
});

// ---- Sarvam is tried again after a short wait (live test, 29 Nov: one failure kept it off all session) ----

test("speaking: after a failure Sarvam is retried after a short wait, and the badge clears when it works", async () => {
  let t = 0;
  let fails = 0;
  let recovers = 0;
  const s = new SarvamSpeaker(new LocalSpeaker(manifest), () => fails++, { now: () => t, onRecover: () => recovers++ });
  fetchImpl = async () => new Response("{}", { status: 429 });
  await s.speak([FARMER_WORDS]);
  assert.equal(fetchCalls, 1);
  assert.equal(s.degraded, true);
  t += RETRY_FIRST_MS - 1;
  await s.speak([FARMER_WORDS]);
  assert.equal(fetchCalls, 1, "not retried inside the wait");
  t += 1;
  fetchImpl = async () => new Response(new Uint8Array([0x49, 0x44, 0x33]), { status: 200 });
  played.length = 0;
  await s.speak([FARMER_WORDS]);
  assert.equal(fetchCalls, 2, "retried once the wait is over");
  assert.deepEqual(played, ["blob:sarvam-audio"]);
  assert.equal(s.degraded, false);
  assert.deepEqual([fails, recovers], [1, 1]);
});

test("speaking: failures in a row wait longer each time, up to 5 minutes", async () => {
  let t = 0;
  fetchImpl = async () => new Response("{}", { status: 402 });
  const s = new SarvamSpeaker(new LocalSpeaker(manifest), undefined, { now: () => t });
  await s.speak([FARMER_WORDS]); // fails; wait 30 s
  t += RETRY_FIRST_MS;
  await s.speak([FARMER_WORDS]); // retried, fails; wait 60 s
  assert.equal(fetchCalls, 2);
  t += RETRY_FIRST_MS;
  await s.speak([FARMER_WORDS]);
  assert.equal(fetchCalls, 2, "second wait is longer");
  t += RETRY_FIRST_MS;
  await s.speak([FARMER_WORDS]);
  assert.equal(fetchCalls, 3);
  for (let i = 0; i < 10; i++) {
    t += RETRY_MAX_MS;
    await s.speak([FARMER_WORDS]);
  }
  assert.equal(fetchCalls, 13, "never waits more than 5 minutes");
});

test("listening: after Sarvam fails, browser speech is used, then Sarvam is tried again after the wait", async () => {
  let t = 0;
  const sarvam = new FakeRecognizer("sarvam", [{ ok: false, reason: "network", detail: "server 429" }, { ok: true, text: "అవును" }]);
  const browser = new FakeRecognizer("browser", [{ ok: true, text: "ఆక్సిజన్ 2.8" }]);
  let switched = 0;
  let recovered = 0;
  const r = new FallbackRecognizer(sarvam, browser, () => switched++, { now: () => t, onRecover: () => recovered++ });
  assert.equal((await r.listen()).ok, false);
  assert.equal(r.kind, "browser");
  assert.deepEqual(await r.listen(), { ok: true, text: "ఆక్సిజన్ 2.8" });
  t += RETRY_FIRST_MS;
  assert.equal(r.kind, "sarvam", "Sarvam again after the wait");
  assert.deepEqual(await r.listen(), { ok: true, text: "అవును" });
  assert.equal(r.degraded, false);
  assert.deepEqual([sarvam.calls, browser.calls, switched, recovered], [2, 1, 1, 1]);
});

test("listening: without a working browser recogniser (e.g. Brave), Sarvam keeps being used", async () => {
  const sarvam = new FakeRecognizer("sarvam", [{ ok: false, reason: "network" }, { ok: true, text: "అవును" }]);
  const browser = new FakeRecognizer("browser", []);
  browser.available = () => false;
  const r = new FallbackRecognizer(sarvam, browser);
  assert.deepEqual(await r.listen(), { ok: false, reason: "network" });
  assert.equal(r.kind, "sarvam");
  assert.deepEqual(await r.listen(), { ok: true, text: "అవును" });
});

// ---- spending limits (429 + Retry-After): the same quiet fallback, and no retry before the server says ----

const LIMITED = (seconds: number) => async () => new Response(JSON.stringify({ error: "Sarvam daily limit reached" }), { status: 429, headers: { "retry-after": String(seconds) } });

test("speaking: a spending limit falls back to the clips and waits as long as the server says", async () => {
  let t = 0;
  fetchImpl = LIMITED(3600);
  const s = new SarvamSpeaker(new LocalSpeaker(manifest), undefined, { now: () => t });
  await s.speak([FARMER_WORDS]);
  assert.equal(fetchCalls, 1);
  assert.deepEqual(played, ["/audio/te/you_said_to_me.mp3", "/audio/te/correct_q.mp3"], "the recorded pieces still play");
  t += RETRY_MAX_MS; // 5 minutes: the usual retry would have happened by now
  await s.speak([FARMER_WORDS]);
  assert.equal(fetchCalls, 1, "not retried inside the server's wait");
  t = 3600_000;
  fetchImpl = OK_AUDIO;
  played.length = 0;
  await s.speak([FARMER_WORDS]);
  assert.equal(fetchCalls, 2, "retried once the wait is over");
  assert.deepEqual(played, ["blob:sarvam-audio"]);
});

test(`speaking: a line longer than ${MAX_TTS_CHARS} characters is never sent; its clips play and Sarvam stays on`, async () => {
  fetchImpl = OK_AUDIO;
  let failed = 0;
  const s = new SarvamSpeaker(new LocalSpeaker(manifest), () => failed++);
  await s.speak([techReadback("ఏ".repeat(MAX_TTS_CHARS))]);
  assert.equal(fetchCalls, 0);
  assert.deepEqual(played, ["/audio/te/you_said_to_me.mp3", "/audio/te/correct_q.mp3"]);
  assert.equal(failed, 0);
  assert.equal(s.degraded, false);
});

test("listening: a spending limit switches to browser listening until the server's wait is over", async () => {
  const r = new SarvamRecognizer();
  fetchImpl = LIMITED(600);
  const res = await r.transcribe(new Blob([new Uint8Array(500)]));
  assert.deepEqual(res, { ok: false, reason: "network", detail: "server 429", retryAfterMs: 600_000 });

  let t = 0;
  const sarvam = new FakeRecognizer("sarvam", [res, { ok: true, text: "అవును" }]);
  const browser = new FakeRecognizer("browser", [{ ok: true, text: "ఆక్సిజన్ 2.8" }]);
  const f = new FallbackRecognizer(sarvam, browser, undefined, { now: () => t });
  const first = await f.listen();
  assert.equal(!first.ok && first.reason, "no_speech", "the farmer is asked to say it again, no error shown");
  t += RETRY_FIRST_MS;
  assert.equal(f.kind, "browser", "still browser after 30 s: the server said 10 minutes");
  assert.deepEqual(await f.listen(), { ok: true, text: "ఆక్సిజన్ 2.8" });
  t = 600_000;
  assert.equal(f.kind, "sarvam");
  assert.deepEqual(await f.listen(), { ok: true, text: "అవును" });
});
