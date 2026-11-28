import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyTechStep } from "./aftercall.ts";
import { start, step, type Ctx, type Input, type Reply } from "./conversation.ts";

const ctx: Ctx = { ponds: [], now: "2026-11-29T10:00:00.000Z", today: "2026-11-29" };
const pondCtx: Ctx = {
  ...ctx,
  ponds: [{
    id: "pond-2", number: 2, nameEn: "Pond 2 West", nameTe: "రెండో చెరువు (పడమర)", sideEn: "West", sideTe: "పడమర", cropDay: 49, isSample: true,
    lastDo: null, lastFeed: null, lastConcern: null, openConcerns: 0,
  }],
};
const heard = (text: string): Input => ({ type: "heard", text });
const said = (r: Reply) => r.say.map((l) => `${l.te} | ${l.en}`).join("\n");

test("ordinary actions are checklist steps", () => {
  for (const t of ["ఈ సాయంత్రం మళ్ళీ నీళ్లు టెస్ట్ చేయండి", "రాత్రంతా ఏరేటర్లు నడపండి", "రేపు ఉదయం చెక్ ట్రే చూడండి"]) {
    assert.equal(classifyTechStep(t), "action", t);
  }
});

test("medicines, quantities and doses are flagged", () => {
  for (const t of ["ఎకరానికి 2 లీటర్లు మందు చల్లండి", "500 గ్రాములు మినరల్ మిక్స్ కలపండి", "probiotic వేయండి", "10 kg lime వేయండి", "zeolite 25 kg"]) {
    assert.equal(classifyTechStep(t), "medicine", t);
  }
});

function run(r0: Reply, inputs: Input[], c = pondCtx) {
  const rs = [r0];
  for (const i of inputs) rs.push(step(rs[rs.length - 1].session, i, c));
  return rs;
}

test("after the call: each step read back, saved only after a clear yes, medicine kept verbatim", () => {
  const first = start(pondCtx, { mode: "aftercall", pondId: "pond-2" });
  assert.match(said(first), /మొదటిది ఏమిటి\?/);
  const rs = run(first, [heard("ఈ సాయంత్రం మళ్ళీ నీళ్లు టెస్ట్ చేయండి"), heard("హ"), heard("అవును")]);
  assert.match(said(rs[1]), /మీరు చెప్పింది: “ఈ సాయంత్రం మళ్ళీ నీళ్లు టెస్ట్ చేయండి”/);
  assert.equal(rs[2].effect, null, "weak yes never saves");
  assert.deepEqual(rs[3].effect, { type: "save_tech_step", payload: { pondId: "pond-2", text: "ఈ సాయంత్రం మళ్ళీ నీళ్లు టెస్ట్ చేయండి" } });

  const saved = step(rs[3].session, { type: "save_result", ok: true, id: 1 }, pondCtx);
  assert.equal(saved.session.step, "ac_more");
  const med = run(saved, [heard("ఎకరానికి 2 లీటర్లు మందు చల్లండి")]);
  const m = med[1];
  assert.equal(m.session.tech?.kind, "medicine");
  assert.match(said(m), /టెక్నీషియన్‌తో మళ్ళీ నిర్ధారించుకోండి/);
  assert.match(said(m), /“ఎకరానికి 2 లీటర్లు మందు చల్లండి”/, "stored in the farmer's exact words");
  assert.doesNotMatch(said(m), /సూచించలేను/, "no refusal: the app is recording, not advising");
  const yes = step(m.session, heard("అవును"), pondCtx);
  assert.equal(yes.effect?.type === "save_tech_step" && yes.effect.payload.text, "ఎకరానికి 2 లీటర్లు మందు చల్లండి");
  const end = run(step(yes.session, { type: "save_result", ok: true }, pondCtx), [heard("అంతే")]);
  assert.equal(end[1].session.step, "done");
  assert.match(said(end[1]), /అన్నీ సేవ్ అయ్యాయి/);
});

test("after the call: no at read-back asks again and saves nothing", () => {
  const rs = run(start(pondCtx, { mode: "aftercall", pondId: "pond-2" }), [heard("ఏరేటర్లు నడపండి"), heard("కాదు")]);
  assert.equal(rs[2].session.step, "ac_step");
  assert.ok(rs.every((r) => r.effect === null));
});

test("checklist ticked by voice; no keeps the task open", () => {
  const items = [{ id: 1, text: "ఈ సాయంత్రం నీళ్లు టెస్ట్ చేయండి" }, { id: 2, text: "ఏరేటర్లు నడపండి" }];
  const first = start(pondCtx, { mode: "checklist", pondId: "pond-2", checklist: items });
  assert.match(said(first), /“ఈ సాయంత్రం నీళ్లు టెస్ట్ చేయండి”: చేశారా\?/);
  const r1 = step(first.session, heard("అవును"), pondCtx);
  assert.deepEqual(r1.effect, { type: "tick_step", payload: { id: 1, done: true } });
  const r2 = step(r1.session, { type: "save_result", ok: true }, pondCtx);
  assert.match(said(r2), /ఏరేటర్లు నడపండి/);
  const r3 = step(r2.session, heard("లేదు"), pondCtx);
  assert.equal(r3.effect, null);
  assert.equal(r3.session.step, "done");
  assert.match(said(r3), /జాబితాలో ఉంచాను/);
  assert.equal(start(pondCtx, { mode: "checklist", checklist: [] }).session.step, "done");
});
