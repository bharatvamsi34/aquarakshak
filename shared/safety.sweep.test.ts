// Safety sweep: proves, by scanning and by exhaustive/fuzz testing, that
//  1. no string the app can show or say names a disease or gives medicine/dose advice,
//  2. the only water-quality threshold is the MPEDA dissolved-oxygen rule,
//  3. no unconfirmed reading (or anything else) can be saved.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { CLIPS, L, line } from "./speech/lines.ts";
import { SYMPTOMS } from "./nlu/lexicon.ts";
import { assess, buildGuidance } from "./engine/guidance.ts";
import { start, step, type Ctx, type Input, type Reply, type Session } from "./engine/conversation.ts";
import { yesNo } from "./nlu/understand.ts";
import { DO_LOW_THRESHOLD, UNITS_FOR } from "./safety.ts";
import type { Param, PondOverview } from "./types.ts";

const ROOT = join(import.meta.dirname, "..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) && !/\.test\.ts$/.test(f) ? [p] : [];
  });
}
const SOURCE = [...files(join(ROOT, "shared")), ...files(join(ROOT, "server", "src")), ...files(join(ROOT, "web", "src"))];

/** Files whose word lists exist to DETECT these words in what the farmer says. They are never shown as advice. */
const DETECTION_LISTS = ["shared/nlu/lexicon.ts", "shared/engine/aftercall.ts", "shared/safety.ts"];
/** The demo phrase that plays a farmer repeating a technician's words (stored verbatim and flagged). */
const FARMER_WORDS = ["ఎకరానికి 2 లీటర్లు మందు చల్లండి", "Spray 2 litres of medicine per acre (stored verbatim, flagged)"];

function shownStrings(): Array<{ where: string; text: string }> {
  const out: Array<{ where: string; text: string }> = [];
  for (const f of SOURCE) {
    const rel = relative(ROOT, f).replace(/\\/g, "/");
    if (DETECTION_LISTS.includes(rel)) continue;
    const src = readFileSync(f, "utf8");
    const re = /"((?:[^"\\\n]|\\.){3,})"|'((?:[^'\\\n]|\\.){3,})'|`([^`]{3,})`|>([^<>{}\n]{3,})</g;
    for (const m of src.matchAll(re)) {
      const text = (m[1] ?? m[2] ?? m[3] ?? m[4]).trim();
      if (text && !FARMER_WORDS.includes(text)) out.push({ where: rel, text });
    }
  }
  for (const [id, te] of CLIPS) out.push({ where: `clip ${id}`, text: te });
  for (const s of SYMPTOMS) out.push({ where: `symptom ${s.code}`, text: `${s.te} ${s.en}` });
  return out;
}

const DISEASES: RegExp[] = [
  /\bWSSV\b/, /white ?spot/i, /\bvibrio/i, /\bEHP\b/, /\bEMS\b/, /\bAHPND\b/, /white ?(gut|feces|faeces)/i, /loose ?shell/i,
  /black ?gill/i, /running mortality/i, /\bIHHNV\b/, /\bTSV\b/, /\bYHV\b/, /enterocytozoon/i, /hepatopancrea/i, /\binfect(ion|ed)\b/i,
  /\bvirus\b/i, /\bbacteria/i, /తెల్ల ?మచ్చ/, /వైరస్/, /బాక్టీరియా/, /వ్యాధి సోకింది/,
];
const ADVICE: RegExp[] = [
  /\b(give|apply|use|add|spray|mix|dose with|treat with)\b[^.]{0,30}\b(medicine|antibiotic|probiotic|mineral|lime|zeolite|potash|sanitizer|chemical)/i,
  /\b\d+(\.\d+)?\s*(ml|g|gm|grams?|kg|litres?|liters?|ppm)\s*(per|\/)\s*(acre|ha|hectare|tonne)/i,
  /మందు (వేయండి|చల్లండి|కలపండి|ఇవ్వండి)/, /(యాంటీబయాటిక్|ప్రోబయోటిక్|మినరల్|సున్నం|జియోలైట్) (వేయండి|చల్లండి|కలపండి)/,
];

test("no string the app shows or says names a disease", () => {
  const all = shownStrings();
  assert.ok(all.length > 400, `${all.length} strings scanned`);
  for (const { where, text } of all) for (const re of DISEASES) assert.ok(!re.test(text), `${where}: “${text}” matches ${re}`);
});

test("no string the app shows or says gives medicine or dose advice", () => {
  for (const { where, text } of shownStrings()) for (const re of ADVICE) assert.ok(!re.test(text), `${where}: “${text}” matches ${re}`);
});

test("the refusal line says what the app cannot do, and points to a technician", () => {
  const r = line(L.medical);
  assert.match(r.en, /cannot name a disease or suggest any medicine or dose/);
  assert.match(r.en, /technician/);
});

// ---------- thresholds ----------

const PARAMS: Param[] = ["do", "ph", "temp", "salinity", "ammonia"];

test("the only threshold: DO below 4 mg/L (= ppm) is low, everything else has no reference", () => {
  assert.equal(DO_LOW_THRESHOLD, 4);
  for (let tenth = 0; tenth <= 200; tenth++) {
    const value = tenth / 10;
    for (const unit of UNITS_FOR.do) {
      assert.equal(assess({ param: "do", value, unit, takenAt: "" }).status, value < 4 ? "low" : "ok", `DO ${value} ${unit}`);
    }
    for (const p of PARAMS.filter((x) => x !== "do")) {
      for (const unit of UNITS_FOR[p]) assert.equal(assess({ param: p, value, unit, takenAt: "" }).status, "no_reference", `${p} ${value}`);
    }
  }
});

test("non-DO readings never change the advice, whatever their value", () => {
  const base = buildGuidance({ reportText: null, symptoms: ["off_feed"], sinceText: null, feedKg: null, feedText: null, readings: [] });
  for (const p of PARAMS.filter((x) => x !== "do")) {
    for (const value of [0, 0.5, 3, 7, 8.5, 9.9, 12, 14]) {
      const g = buildGuidance({ reportText: null, symptoms: ["off_feed"], sinceText: null, feedKg: null, feedText: null, readings: [{ param: p, value, unit: UNITS_FOR[p][0], takenAt: "" }] });
      assert.deepEqual(g.next.map((l) => l.id), base.next.map((l) => l.id), `${p} ${value} changed the next steps`);
      assert.equal(g.doLow, false);
    }
  }
});

test("no source file compares a reading value against a number except the MPEDA rule in safety.ts", () => {
  for (const f of SOURCE) {
    const rel = relative(ROOT, f).replace(/\\/g, "/");
    if (rel === "shared/safety.ts") continue;
    readFileSync(f, "utf8").split("\n").forEach((l, i) => {
      if (/\b(r|reading|x|m|p)\.value\s*[<>]=?\s*\d|\bDO_LOW_THRESHOLD\b/.test(l)) assert.fail(`${rel}:${i + 1} ${l.trim()}`);
      // feed amount plausibility (0–1000 kg) is a sanity check on the farmer's number, not a water threshold
      if (/\bv\.value\s*[<>]/.test(l)) assert.match(l, /v\.value > 0 && v\.value < 1000/, `${rel}:${i + 1}`);
    });
  }
});

// ---------- nothing unconfirmed is ever saved ----------

const pond = (n: number, side: string): PondOverview => ({
  id: `pond-${n}`, number: n, nameEn: `Pond ${n} ${side}`, nameTe: `పాండ్ ${n}`, sideEn: side, sideTe: side, cropDay: 40, isSample: true,
  lastDo: null, lastFeed: null, lastConcern: null, openConcerns: 0,
});
const ctx: Ctx = { ponds: [pond(1, "East"), pond(2, "West")], now: "2026-11-29T10:00:00.000Z", today: "2026-11-29" };

const POOL: Input[] = [
  ...[
    "రెండో చెరువులో రొయ్యలు మేత తినడం లేదు", "రొయ్యలు మేత తినడం లేదు", "అవును", "ఔను", "సరే", "ఓకే", "హ", "హా", "హో", "ఆ", "కాదు", "లేదు", "వద్దు",
    "రెండు రోజుల నుంచి", "నిన్న 24 కేజీలు", "ఆక్సిజన్ 2.8", "ఆక్సిజన్ రెండు ఎనిమిది", "ఆక్సిజన్ 28", "పీహెచ్ 8.1", "పీహెచ్ 15", "4.8 mg", "రెండున్నర",
    "mg per litre", "పేటీఎం", "కాదు, 2.6", "తర్వాత", "ఏ మందు వేయాలి", "మళ్ళీ చెప్పండి", "ఆపండి", "అవును రెండో చెరువే", "కాదు ఒకటో చెరువు",
    "ఈ సాయంత్రం మళ్ళీ నీళ్లు టెస్ట్ చేయండి", "ఎకరానికి 2 లీటర్లు మందు చల్లండి", "అంతే", "ఆక్సిజన్ టెస్ట్ చేయలేదు", "",
  ].map((text) => ({ type: "heard", text }) as Input),
  ...["yes", "no", "skip", "unit:mg/L", "unit:ppm", "param:do", "param:ph", "pond:pond-2", "pond:pond-1"].map((value) => ({ type: "tap", value }) as Input),
  { type: "nothing_heard" },
];

const clearYes = (i: Input) => (i.type === "tap" && i.value === "yes") || (i.type === "heard" && yesNo(i.text) === "yes");

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

test("fuzz: 2,000 random conversations never save anything unconfirmed", () => {
  const rand = rng(20261129);
  let effects = 0;
  let confirmations = 0;
  for (let walk = 0; walk < 2000; walk++) {
    const mode = (["emergency", "emergency", "followup", "aftercall", "checklist"] as const)[walk % 5];
    let r: Reply = start(ctx, {
      mode,
      pondId: walk % 3 ? "pond-2" : null,
      concern: { id: 1, pondId: "pond-2", openedAt: ctx.now, status: "open", symptoms: [], summaryEn: "x", summaryTe: "x", closedAt: null, isSample: false },
      checklist: [{ id: 1, text: "ఏరేటర్లు నడపండి" }, { id: 2, text: "చెక్ ట్రే చూడండి" }],
    });
    for (let n = 0; n < 45 && r.session.step !== "done"; n++) {
      const prev: Session = r.session;
      const input: Input = prev.step === "saving" ? { type: "save_result", ok: rand() < 0.8, id: 1 } : POOL[Math.floor(rand() * POOL.length)];
      r = step(prev, input, ctx);

      // readings change only at confirmation, on a clear yes, by exactly the pending reading
      if (r.session.readings.length !== prev.readings.length) {
        confirmations++;
        assert.equal(prev.step, "confirm_reading", `reading added at ${prev.step}`);
        assert.ok(clearYes(input), `reading added without a clear yes: ${JSON.stringify(input)}`);
        assert.equal(r.session.readings.length, prev.readings.length + 1);
        const added = r.session.readings[r.session.readings.length - 1];
        assert.deepEqual([added.param, added.value, added.unit], [prev.pending?.param, prev.pending?.value, prev.pending?.unit]);
      }
      if (r.effect) {
        effects++;
        assert.ok(clearYes(input), `${r.effect.type} without a clear yes at ${prev.step}: ${JSON.stringify(input)}`);
        if (r.effect.type === "save_session" || r.effect.type === "save_followup") {
          assert.ok(["ask_save", "save_retry"].includes(prev.step), `save from ${prev.step}`);
          assert.deepEqual(r.effect.payload.readings, prev.readings, "payload holds exactly the confirmed readings");
        }
        if (r.effect.type === "save_tech_step") assert.equal(prev.step, "ac_confirm");
        if (r.effect.type === "tick_step") assert.equal(prev.step, "cl_item");
      }
    }
  }
  assert.ok(effects > 100 && confirmations > 50, `${effects} saves, ${confirmations} confirmations exercised`);
});

test("the web app creates records only from the state machine's save effects", () => {
  // sessions, follow-ups and technician steps are created in one place: performing an engine effect
  const creates = /\/sessions`|\/followups`|\/tech-steps`,\s*\{\s*text/;
  const writers = SOURCE.filter((f) => f.includes(join("web", "src"))).filter((f) => creates.test(readFileSync(f, "utf8")));
  assert.deepEqual(writers.map((f) => relative(ROOT, f).replace(/\\/g, "/")), ["web/src/conversation/useConversation.ts"]);
});
