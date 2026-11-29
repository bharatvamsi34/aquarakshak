// When Sarvam fails or the credits run out, the app falls back to browser speech and the recorded
// clips, without breaking. Sarvam, the network and audio playback are faked; no key or browser needed.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { CLIPS, L, line, heardReading } from "../../../shared/speech/lines.ts";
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

// all 121 clips are recorded (as shipped)
const manifest = { clips: Object.fromEntries([...CLIPS.keys()].map((id) => [id, `${id}.mp3`])) };
const LOW_OXYGEN = line(L.doLow);
const TWO_POINT_EIGHT = heardReading("do", 2.8);

beforeEach(() => {
  played.length = 0;
  fetchCalls = 0;
});

for (const [name, impl] of [
  ["credits run out (402)", async () => new Response(JSON.stringify({ error: "Sarvam /text-to-speech failed (402 insufficient_quota_error)" }), { status: 402 })],
  ["rate limited (429)", async () => new Response("{}", { status: 429 })],
  ["Sarvam down (502)", async () => new Response("{}", { status: 502 })],
  ["network unreachable", async () => { throw new TypeError("Failed to fetch"); }],
] as Array<[string, () => Promise<Response>]>) {
  test(`speaking: ${name} → recorded clips, and Sarvam is not retried line by line`, async () => {
    fetchImpl = impl;
    let failed = 0;
    const s = new SarvamSpeaker(new LocalSpeaker(manifest), () => failed++);
    await s.speak([LOW_OXYGEN, TWO_POINT_EIGHT]);
    assert.equal(fetchCalls, 1, "one failed request, then no more Sarvam calls");
    assert.equal(failed, 1);
    assert.equal(s.degraded, true);
    assert.deepEqual(played, [
      "/audio/te/do_low.mp3",
      "/audio/te/param_do.mp3", "/audio/te/n2.mp3", "/audio/te/point.mp3", "/audio/te/n8.mp3", "/audio/te/i_heard.mp3",
    ]);
    assert.equal(s.mode(), "clips");
    played.length = 0;
    await s.speak([line(L.qSave)]);
    assert.equal(fetchCalls, 1, "still no new Sarvam call");
    assert.deepEqual(played, ["/audio/te/q_save.mp3"]);
  });
}

test("speaking: when Sarvam works, it speaks the whole line and no clips are used", async () => {
  fetchImpl = async () => new Response(new Uint8Array([0x49, 0x44, 0x33]), { status: 200, headers: { "content-type": "audio/mpeg" } });
  const s = new SarvamSpeaker(new LocalSpeaker(manifest));
  await s.speak([LOW_OXYGEN]);
  assert.deepEqual(played, ["blob:sarvam-audio"]);
  assert.equal(s.degraded, false);
  assert.equal(s.mode(), "server");
});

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
