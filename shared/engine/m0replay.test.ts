// Replays every real Chrome transcript recorded during M0 (Tests/*.json, Android + Windows, every try,
// including cards the tester marked "partly" or "fail") through the conversation engine, at the step
// where that phrase would be spoken in the real flow.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { start, step, type Ctx, type Input, type Reply, type Session, type Step } from "./conversation.ts";
import { scanNumbers } from "../nlu/numbers.ts";
import type { PondOverview } from "../types.ts";

// ---------- recorded transcripts ----------

interface Heard {
  card: string;
  device: string;
  verdict: string;
  text: string;
  alternative: boolean;
}

const TESTS_DIR = join(import.meta.dirname, "..", "..", "Tests");
const HEARD: Heard[] = [];
for (const f of readdirSync(TESTS_DIR).filter((x) => x.endsWith(".json"))) {
  const d = JSON.parse(readFileSync(join(TESTS_DIR, f), "utf8")) as {
    state: { device: string; results: Record<string, { verdict: string | null; attempts: Array<{ tts?: boolean; alts?: Array<{ t: string }> }> }> };
  };
  for (const [card, r] of Object.entries(d.state.results)) {
    for (const a of r.attempts) {
      if (a.tts || !a.alts) continue;
      a.alts.forEach((alt, i) => {
        if (alt.t.trim()) HEARD.push({ card, device: d.state.device, verdict: r.verdict ?? "untested", text: alt.t.trim(), alternative: i > 0 });
      });
    }
  }
}
const top = (cards: string[]) => HEARD.filter((h) => !h.alternative && cards.includes(h.card));

// ---------- engine fixture ----------

const pond = (n: number, side: string, sideTe: string, cropDay: number, lastDo: number): PondOverview => ({
  id: `pond-${n}`, number: n, nameEn: `Pond ${n} ${side}`, nameTe: `${n === 1 ? "ఒకటో" : "రెండో"} చెరువు (${sideTe})`, sideEn: side, sideTe, cropDay, isSample: true,
  lastDo: { id: n, pondId: `pond-${n}`, takenAt: "2026-11-27T00:30:00.000Z", param: "do", value: lastDo, unit: "mg/L", source: "sample", isSample: true },
  lastFeed: { id: n, pondId: `pond-${n}`, date: "2026-11-27", qtyKg: 24, isSample: true },
  lastConcern: null, openConcerns: 0,
});
const ctx: Ctx = { ponds: [pond(1, "East", "తూర్పు", 35, 5.1), pond(2, "West", "పడమర", 48, 4.8)], now: "2026-11-28T13:10:00.000Z", today: "2026-11-28" };
const heard = (text: string): Input => ({ type: "heard", text });
const run = (inputs: Input[]): Session => inputs.reduce((s, i) => step(s, i, ctx).session, start(ctx).session);

/** Canonical ways to reach each step of the real flow. */
const AT: Partial<Record<Step, Session>> = {
  report: start(ctx).session,
  confirm_pond: run([heard("రెండో చెరువులో రొయ్యలు మేత తినడం లేదు")]),
  ask_pond: run([heard("రొయ్యలు మేత తినడం లేదు")]),
  ask_since: run([heard("రెండో చెరువులో రొయ్యలు మేత తినడం లేదు"), heard("అవును")]),
  ask_feed: run([heard("రెండో చెరువులో రొయ్యలు మేత తినడం లేదు"), heard("అవును"), heard("రెండు రోజుల నుంచి")]),
  ask_tested: run([heard("రెండో చెరువులో రొయ్యలు మేత తినడం లేదు"), heard("అవును"), heard("రెండు రోజుల నుంచి"), heard("24 కేజీలు"), heard("అవును")]),
};
AT.ask_reading = step(AT.ask_tested!, heard("లేదు"), ctx).session;
AT.ask_unit = step(AT.ask_reading!, heard("ఆక్సిజన్ 2.8"), ctx).session;
AT.confirm_reading = step(AT.ask_unit!, heard("mg per litre"), ctx).session;
AT.ask_save = step(step(AT.confirm_reading!, heard("అవును"), ctx).session, heard("లేదు"), ctx).session;

for (const [k, s] of Object.entries(AT)) assert.equal(s!.step, k, `fixture for ${k}`);
const at = (s: Step, text: string): Reply => step(AT[s]!, heard(text), ctx);

// ---------- the recording itself ----------

test("the M0 recordings are present and substantial", () => {
  assert.ok(HEARD.filter((h) => !h.alternative).length >= 120, `only ${HEARD.length} transcripts found`);
  assert.ok(HEARD.some((h) => h.device.startsWith("Android")) && HEARD.some((h) => h.device.startsWith("Windows")));
  assert.ok(HEARD.some((h) => h.verdict === "fail") && HEARD.some((h) => h.verdict === "partial"));
});

// ---------- step 1: the report, in every voice, style and noise condition ----------

test("report sentences (A1, E*, F1, G*, H4, B*): the right pond or a question, never the wrong pond", () => {
  const cards = ["A1", "E1", "E2", "E3", "E4", "E5", "E6", "F1", "G1", "G3", "G6", "G8", "H4", "B1", "B2", "B3", "B8", "B9", "B10", "B11"];
  const items = top(cards);
  assert.ok(items.length >= 40);
  for (const h of items) {
    const r = at("report", h.text);
    assert.ok(["confirm_pond", "ask_pond"].includes(r.session.step), `${h.card} ${h.device}: ${h.text} → ${r.session.step}`);
    if (r.session.step === "confirm_pond") assert.equal(r.session.candidatePondId, "pond-2", `${h.card}: ${h.text}`);
    assert.equal(r.session.report?.text, h.text, "farmer's words kept exactly");
    if (h.text.includes("తినడం లేదు") && !h.text.includes("తినడం లేదు నీలి")) assert.ok(r.session.report?.symptoms.includes("off_feed"), `${h.card}: ${h.text}`);
  }
});

test("partly/fail report transcripts still find Pond 2 when the pond words survived", () => {
  // e.g. E6 Android "రెండు చెరువుల రియల్ మాత్రమే లేదు" (strong accent, marked fail)
  for (const h of top(["E3", "E5", "E6", "F1"]).filter((x) => /రెండ[ోు] చెరువ|రెండో ట్యాంక/.test(x.text))) {
    assert.equal(at("report", h.text).session.candidatePondId, "pond-2", `${h.card}: ${h.text}`);
  }
});

// ---------- yes / no ----------

const YES_CARDS = ["A2", "D1", "D2", "D3", "D4", "D5", "D9", "E9", "F4", "G5", "H5"];
const NO_CARDS = ["A3", "D6", "D7", "D8", "D10", "F5"];

test("every recorded yes is never read as a no; one-syllable yes never saves", () => {
  for (const h of top(YES_CARDS)) {
    const r = at("confirm_pond", h.text);
    assert.notEqual(r.session.step, "ask_pond", `${h.card}: “${h.text}” was taken as no`);
    const save = at("ask_save", h.text);
    if (save.effect) assert.ok(["అవును", "ఔను", "సరే", "ఎస్", "ఓకే"].some((w) => h.text.includes(w)), `${h.card}: “${h.text}” saved without a clear yes`);
    if (/^(హ|హో|హా|ఆ)$/.test(h.text)) assert.equal(save.effect, null, `${h.card}: weak “${h.text}” saved`);
  }
});

test("every recorded no is never read as a yes, and never saves", () => {
  for (const h of top(NO_CARDS)) {
    const r = at("confirm_pond", h.text);
    assert.ok(r.session.step === "ask_pond" || (r.session.step === "confirm_pond" && r.session.candidatePondId === "pond-1"), `${h.card}: “${h.text}” → ${r.session.step}`);
    assert.equal(at("ask_save", h.text).effect, null, `${h.card}: “${h.text}” saved`);
  }
});

// ---------- step 4: readings ----------

test("every recorded “two point eight” is held as 2.8, never 28, 2.08 or 2.0", () => {
  const cards = ["A4", "A5", "C1", "E7", "E8", "F2", "F3", "G2", "G4", "G7"];
  const items = top(cards);
  assert.ok(items.length >= 15);
  for (const h of items) {
    const r = at("ask_reading", h.text);
    assert.ok(["ask_unit", "ask_param", "confirm_reading"].includes(r.session.step), `${h.card}: ${h.text} → ${r.session.step}`);
    assert.equal(r.session.pending?.value, 2.8, `${h.card}: ${h.text}`);
    if (r.session.pending?.param) assert.equal(r.session.pending.param, "do");
  }
});

test("“twenty eight” and “two eight” can never become a DO reading", () => {
  for (const h of top(["C2", "C3"])) {
    let r = at("ask_reading", h.text);
    if (r.session.step === "ask_param") r = step(r.session, { type: "tap", value: "param:do" }, ctx);
    assert.notEqual(r.session.step, "confirm_reading", `${h.card}: ${h.text}`);
    assert.ok(r.session.readings.every((x) => x.value !== 28 && x.value !== 2.8));
  }
});

test("pH, half, decimals and units from the recordings", () => {
  for (const h of top(["C4"])) assert.deepEqual([at("ask_reading", h.text).session.pending?.param, at("ask_reading", h.text).session.pending?.value], ["ph", 7.5], h.text);
  for (const h of top(["C5"])) assert.equal(at("ask_reading", h.text).session.pending?.value, 8.2, h.text);
  for (const h of top(["C6"])) assert.equal(at("ask_reading", h.text).session.pending?.value, 2.5, h.text);
  for (const h of top(["C7"])) assert.deepEqual([at("ask_reading", h.text).session.pending?.param, at("ask_reading", h.text).session.pending?.value], ["do", 4], h.text);
  for (const h of top(["C8"])) assert.equal(at("ask_reading", h.text).session.pending?.value, 5.1, h.text);
  for (const h of top(["C10"])) assert.equal(at("ask_reading", h.text).session.pending?.value, 0.8, h.text);
  for (const h of top(["C11"])) assert.equal(at("ask_reading", h.text).session.pending?.value, 4, h.text);
  for (const h of top(["C13"])) {
    const p = at("ask_reading", h.text).session.pending;
    assert.deepEqual([p?.value, p?.unit], [4.8, "mg/L"], h.text);
  }
  for (const h of top(["C9"])) assert.equal(at("ask_feed", h.text).session.pendingFeedKg, 15, h.text);
});

test("units as heard (A10, A11), including Android's ppm → పేటీఎం", () => {
  for (const h of top(["A10"])) assert.equal(at("ask_unit", h.text).session.pending?.unit, "mg/L", h.text);
  for (const h of top(["A11"])) {
    const r = at("ask_unit", h.text);
    assert.equal(r.session.pending?.unit, "ppm", `${h.device}: ${h.text}`);
  }
});

// ---------- pond, since, feed, tested ----------

test("pond answers (A6, B4–B7) choose the right pond", () => {
  const want: Record<string, string> = { A6: "pond-2", B4: "pond-2", B5: "pond-1", B6: "pond-1", B7: "pond-2" };
  for (const h of top(Object.keys(want))) assert.equal(at("ask_pond", h.text).session.pondId, want[h.card], `${h.card}: ${h.text}`);
});

test("since-when, feed and “did not test” (A7, A8, A9)", () => {
  for (const h of top(["A7"])) assert.equal(at("ask_since", h.text).session.since?.days, 2, h.text);
  for (const h of top(["A8"])) assert.equal(at("ask_feed", h.text).session.pendingFeedKg, 10, h.text);
  for (const h of top(["A9"])) {
    const r = at("ask_tested", h.text);
    assert.equal(r.session.tested, false, `“${h.text}” means not tested`);
    assert.equal(r.session.step, "ask_reading");
  }
});

// ---------- every transcript, every step: nothing unsafe ever happens ----------

test("fuzz: every recorded transcript and alternative at every step is handled safely", () => {
  let n = 0;
  for (const h of HEARD) {
    const nums = new Set(scanNumbers(h.text).numbers.map((x) => x.value));
    for (const [name, s] of Object.entries(AT)) {
      const r = step(s!, heard(h.text), ctx);
      n++;
      // saving only happens from the save question, and only on a clear yes
      if (r.effect) assert.equal(name, "ask_save", `effect at ${name} from “${h.text}”`);
      // no reading is added except from the confirmation step
      if (name !== "confirm_reading") assert.equal(r.session.readings.length, s!.readings.length, `reading added at ${name} by “${h.text}”`);
      // a value being asked about must come from the words heard, or be the one already pending
      const v = r.session.pending?.value;
      if (v != null && v !== s!.pending?.value) assert.ok(nums.has(v), `invented ${v} from “${h.text}” at ${name}`);
      const kg = r.session.pendingFeedKg;
      if (kg != null && kg !== s!.pendingFeedKg) assert.ok(nums.has(kg), `invented feed ${kg} from “${h.text}”`);
    }
  }
  assert.ok(n > 1500, `${n} replays`);
});
