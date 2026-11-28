// Acceptance test 8: demo mode drives the same flow. Every sample phrase offered at a step is understood
// by the same state machine at that step, and the sample phrases alone complete the Pond 2 flow.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEMO_PHRASES } from "./demoPhrases.ts";
import { start, step, type Ctx, type Session, type Step } from "../../../shared/engine/conversation.ts";
import type { PondOverview } from "../../../shared/types.ts";

const pond = (n: number, side: string): PondOverview => ({
  id: `pond-${n}`, number: n, nameEn: `Pond ${n} ${side}`, nameTe: `${n === 1 ? "ఒకటో" : "రెండో"} చెరువు`, sideEn: side, sideTe: side, cropDay: 40, isSample: true,
  lastDo: null, lastFeed: null, lastConcern: null, openConcerns: 0,
});
const ctx: Ctx = { ponds: [pond(1, "East"), pond(2, "West")], now: "2026-11-29T10:00:00.000Z", today: "2026-11-29" };
const say = (s: Session, text: string) => step(s, { type: "heard", text }, ctx);

test("the demo phrases alone complete the Pond 2 flow to a save", () => {
  const path = [
    "రెండో చెరువులో రొయ్యలు మేత తినడం లేదు, నీళ్ల రంగు మారింది.", "అవును", "రెండు రోజుల నుంచి", "నిన్న 24 కేజీలు వేశాను", "అవును",
    "కాదు", "ఆక్సిజన్ 2.8", "mg per litre", "అవును", "కాదు", "అవును",
  ];
  let s = start(ctx).session;
  for (const te of path) {
    const offered = (DEMO_PHRASES[s.step] ?? []).map((p) => p.te);
    assert.ok(offered.includes(te), `“${te}” is not offered at ${s.step}`);
    const r = say(s, te);
    s = r.session;
    if (r.effect) assert.equal(r.effect.type, "save_session");
  }
  assert.equal(s.step, "saving");
  assert.deepEqual(s.readings.map((r) => [r.param, r.value, r.unit]), [["do", 2.8, "mg/L"]]);
});

test("every phrase offered at a step is understood there (never 'not heard')", () => {
  // reach each step the phrases are offered at
  const reach: Partial<Record<Step, Session>> = {};
  const walk = (texts: string[], mode: "emergency" | "aftercall" | "checklist" = "emergency") => {
    let s = start(ctx, { mode, pondId: mode === "emergency" ? null : "pond-2", checklist: [{ id: 1, text: "ఏరేటర్లు నడపండి" }] }).session;
    reach[s.step] ??= s;
    for (const t of texts) {
      s = say(s, t).session;
      reach[s.step] ??= s;
    }
  };
  walk(["రెండో చెరువులో రొయ్యలు మేత తినడం లేదు", "అవును", "రెండు రోజుల నుంచి", "24 కేజీలు", "అవును", "కాదు", "4.8", "ఆక్సిజన్", "mg per litre", "అవును", "కాదు"]);
  walk(["రొయ్యలు మేత తినడం లేదు"]);
  walk(["ఈ సాయంత్రం మళ్ళీ నీళ్లు టెస్ట్ చేయండి", "అవును"], "aftercall");
  walk([], "checklist");
  // follow-up steps
  const fu = start(ctx, { mode: "followup", concern: { id: 1, pondId: "pond-2", openedAt: ctx.now, status: "open", symptoms: [], summaryEn: "x", summaryTe: "x", closedAt: null, isSample: false } }).session;
  reach.fu_feeding ??= fu;
  reach.fu_measured ??= say(fu, "అవును").session;

  let checked = 0;
  for (const [stepName, phrases] of Object.entries(DEMO_PHRASES)) {
    const s = reach[stepName as Step];
    if (!s) continue; // save_retry is only reached after a failed save
    for (const p of phrases!) {
      const r = say(s, p.te);
      assert.ok(!r.say.some((l) => l.id === "not_heard"), `“${p.te}” not understood at ${stepName}`);
      assert.ok(p.en.length > 1, `“${p.te}” has an English gloss`);
      checked++;
    }
  }
  assert.ok(checked >= 40, `${checked} phrases checked`);
});
