// Fixes from the live Android + Sarvam test on 29 Nov 2026: one test per finding.
import { test } from "node:test";
import assert from "node:assert/strict";
import { start, step, type Ctx, type Input, type Reply, type Session } from "./conversation.ts";
import { buildGuidance } from "./guidance.ts";
import { detectPond, sinceEnglish, yesNo } from "../nlu/understand.ts";
import { glossFarmer } from "../nlu/gloss.ts";
import type { PondOverview } from "../types.ts";

const pond = (n: number, side: string, sideTe: string): PondOverview => ({
  id: `pond-${n}`, number: n, nameEn: `Pond ${n} ${side}`, nameTe: `${n === 1 ? "ఒకటో" : "రెండో"} చెరువు (${sideTe})`,
  sideEn: side, sideTe, cropDay: 40, isSample: true, lastDo: null, lastFeed: null, lastConcern: null, openConcerns: 0,
});
const ponds = [pond(1, "East", "తూర్పు"), pond(2, "West", "పడమర")];
const ctxAt = (now: string): Ctx => ({ ponds, now, today: now.slice(0, 10) });
const ctx = ctxAt("2026-11-29T13:39:00.000Z"); // 7:09 pm IST

const heard = (text: string): Input => ({ type: "heard", text });
function run(inputs: Input[], c: Ctx = ctx, first: Reply = start(c)): Reply {
  let r = first;
  for (const i of inputs) r = step(r.session, i, c);
  return r;
}

// ---- 3. "2va cheruvulo": a digit with the Telugu ordinal ending is the pond ----

test("Sarvam's '2va cheruvulo' / '2వ చెరువులో' is Pond 2, and the usual confirmation is asked", () => {
  for (const [text, id] of [
    ["2va cheruvulo royyalu meta tinadam ledu", "pond-2"],
    ["2వ చెరువులో రొయ్యలు మేత తినడం లేదు", "pond-2"],
    ["2వది చెరువు", "pond-2"],
    ["1va cheruvulo neella rangu marindi", "pond-1"],
    ["1వ చెరువులో రొయ్యలు చనిపోతున్నాయి", "pond-1"],
    ["2nd pond", "pond-2"],
  ] as const) {
    assert.deepEqual(detectPond(text, ponds), { kind: "one", id }, text);
    const r = run([heard(text)]);
    assert.equal(r.session.step, "confirm_pond", text);
    assert.equal(r.session.candidatePondId, id, text);
    assert.equal(r.session.pondId, null, "not chosen until the farmer says yes");
  }
  assert.match(glossFarmer("2va cheruvulo", ponds), /Pond 2/);
  // a plain amount is still not a pond
  assert.equal(detectPond("2 రోజుల నుంచి", ponds).kind, "none");
});

// ---- 4. durations in English ----

test("the English line translates the duration: 'Since 2 days', not 'Since: 2 రోజుల నుంచి'", () => {
  assert.equal(sinceEnglish("2 రోజుల నుంచి"), "Since 2 days");
  assert.equal(sinceEnglish("రెండు రోజుల నుంచి"), "Since 2 days");
  assert.equal(sinceEnglish("1 రోజు నుంచి"), "Since 1 day");
  assert.equal(sinceEnglish("నిన్నటి నుంచి"), "Since yesterday");
  assert.equal(sinceEnglish("మొన్నటి నుంచి"), "Since the day before yesterday");
  assert.equal(sinceEnglish("ఈ రోజు ఉదయం నుంచి"), "Since today");
  assert.equal(sinceEnglish("2 వారాల నుంచి"), "Since 2 weeks");
  assert.match(sinceEnglish("చాలా కాలం"), /not clear/);
  const g = buildGuidance({ reportText: null, symptoms: [], sinceText: "2 రోజుల నుంచి", feedKg: null, feedText: null, readings: [] });
  const since = g.reported.find((l) => l.id === "since")!;
  assert.equal(since.en, "Since 2 days");
  assert.doesNotMatch(since.en, /[ఀ-౿]/, "no Telugu in the English line");
  assert.match(since.te, /2 రోజుల నుంచి/, "the farmer's words stay in the Telugu line");
});

// ---- 5. the confirmed time is the saved time ----

const TO_CONFIRM: Input[] = [
  heard("రెండో చెరువులో రొయ్యలు మేత తినడం లేదు"), heard("అవును"), heard("రెండు రోజుల నుంచి"), heard("తెలియదు"),
  heard("లేదు"), heard("ఆక్సిజన్ 2.8"), heard("mg per litre"),
];

test("the time read back at confirmation (7:09 pm) is the time saved, even if the yes comes a minute later", () => {
  const atConfirm = run(TO_CONFIRM, ctxAt("2026-11-29T13:39:20.000Z"));
  assert.equal(atConfirm.session.step, "confirm_reading");
  const spoken = atConfirm.say.map((l) => l.en).join(" ");
  assert.match(spoken, /7:09/);
  // the farmer answers at 7:10 pm
  const later = ctxAt("2026-11-29T13:40:05.000Z");
  const yes = step(atConfirm.session, heard("అవును"), later);
  assert.equal(yes.session.readings[0].takenAt, "2026-11-29T13:39:20.000Z");
  let r = step(yes.session, heard("లేదు"), later);
  r = step(r.session, heard("అవును"), later);
  assert.equal(r.effect?.type, "save_session");
  assert.equal(r.effect?.type === "save_session" && r.effect.payload.readings[0].takenAt, "2026-11-29T13:39:20.000Z");
  // asked again after noise: still the same time
  const noisy = step(atConfirm.session, { type: "nothing_heard" }, later);
  assert.match(noisy.say.map((l) => l.en).join(" "), /7:09/);
});

// ---- 6. a short unclear answer is never a yes when confirming a reading or saving ----

const SHORT = ["aa", "Aa.", "aah", "ah", "ఆ", "ఆఁ", "ఆం", "ఆఆ", "ఆ ఆ", "హా", "హాఁ", "హ", "ఊ", "ఊఁ", "hmm", "mm", "అ", "ఏ", "haan"];

test("a short unclear answer like 'aa' never confirms a reading or a save", () => {
  for (const t of SHORT) assert.notEqual(yesNo(t), "yes", t);
  const atConfirm = run(TO_CONFIRM);
  assert.equal(atConfirm.session.step, "confirm_reading");
  for (const t of SHORT) {
    const r = step(atConfirm.session, heard(t), ctx);
    assert.equal(r.session.step, "confirm_reading", t);
    assert.equal(r.session.readings.length, 0, t);
  }
  let s: Session = step(atConfirm.session, heard("అవును"), ctx).session;
  s = step(s, heard("లేదు"), ctx).session;
  assert.equal(s.step, "ask_save");
  for (const t of SHORT) {
    const r = step(s, heard(t), ctx);
    assert.equal(r.effect, null, t);
    assert.equal(r.session.step, "ask_save", t);
  }
  // a clear yes still saves
  assert.equal(step(s, heard("అవును, సేవ్ చేయండి"), ctx).effect?.type, "save_session");
});

// ---- 2. a browser that cannot listen: said clearly, pointing to the buttons and to Chrome ----

test("the 'cannot listen' message is in Telugu and English and points to the buttons and to Chrome", async () => {
  const { cannotListen } = await import("../speech/lines.ts");
  const l = cannotListen();
  assert.match(l.te, /బటన్/);
  assert.match(l.te, /Chrome/);
  assert.match(l.en, /cannot listen/);
  assert.match(l.en, /buttons/);
  assert.match(l.en, /Chrome/);
  assert.ok(l.parts.length > 0, "spoken where the device has a Telugu voice");
});
