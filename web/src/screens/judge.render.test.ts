// Judge view (English): the toggle, the compact "Safety rules active" strip, the step indicator and the
// "rule fired" line on the warning card. Rendered from the real components (see web/test/tsx-loader.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { assess } from "../../../shared/engine/guidance.ts";

register(new URL("../../test/tsx-loader.mjs", import.meta.url));
const { JudgeToggle, SafetyStrip, StepIndicator } = await import("../components/Judge.tsx");
const { GuidancePanel } = await import("../components/GuidancePanel.tsx");
const { JudgeContext, judgeKey, loadJudge, saveJudge } = await import("../judge.ts");
const { MPEDA_RULE } = await import("../mpedaRule.ts");

const plain = (html: string) => html.replace(/<!-- -->/g, "").replace(/&#x27;/g, "'");
const LOW = assess({ param: "do", value: 2.8, unit: "mg/L", takenAt: "2026-11-30T09:00:00.000Z" });
const panel = (judge: boolean) =>
  plain(renderToString(h(JudgeContext.Provider, { value: judge }, h(GuidancePanel, { g: { reported: [], measured: [LOW], next: [], doLow: true } }))));

test("the toggle: a switch labelled 'Judge view (English labels)', off by default for every visitor and remembered per visitor", () => {
  const off = renderToString(h(JudgeToggle, { on: false, onChange: () => {} }));
  assert.match(off, /role="switch"/);
  assert.match(off, /aria-checked="false"/);
  assert.match(off, /Judge view \(English labels\)/);
  assert.match(renderToString(h(JudgeToggle, { on: true, onChange: () => {} })), /aria-checked="true"/);

  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  const A = "a".repeat(32);
  const B = "b".repeat(32);
  assert.equal(loadJudge(store, A), false, "Telugu stays the default page");
  saveJudge(true, store, A);
  assert.equal(loadJudge(store, A), true);
  assert.equal(loadJudge(store, B), false, "another visitor is not affected");
  assert.equal(mem.get(judgeKey(A)), "1");
  saveJudge(false, store, A);
  assert.equal(loadJudge(store, A), false);
  assert.equal(loadJudge(null, A), false, "no storage: off");
});

test("Safety rules strip: one line by default, four rules on tap, the verified rule worded exactly as the warning card words it", () => {
  const html = plain(renderToString(h(SafetyStrip)));
  assert.match(html, /^<details class="safety-strip">/, "closed by default: one line");
  assert.doesNotMatch(html, /<details[^>]* open/);
  const summary = html.slice(html.indexOf("<summary>"), html.indexOf("</summary>"));
  assert.match(summary, /Safety rules active/);
  assert.doesNotMatch(summary, /<li>/, "the rules are not in the one-line summary");
  for (const rule of ["Never names a disease.", "Never suggests a medicine or dose.", "Never saves an unconfirmed reading."]) assert.ok(html.includes(rule), rule);
  // the verified rule: the exact words of the warning card's MPEDA box, with its source
  const card = panel(false);
  assert.ok(card.includes(MPEDA_RULE.en), "the warning card uses these words");
  assert.ok(html.includes(`One verified rule: ${MPEDA_RULE.en}`));
  assert.match(html, /href="https:\/\/mpeda\.gov\.in\/\?page_id=728"/);
  assert.match(html, /Source: MPEDA Better Management Practices/);
  assert.doesNotMatch(html, /means urgent/i, "no wording the app does not already use");
});

test("warning card: in Judge view a line says which rule fired and why; not in the Telugu view", () => {
  const judge = panel(true);
  const banner = judge.slice(judge.indexOf('class="urgent-banner"'), judge.indexOf("</div>", judge.indexOf('class="urgent-banner"')));
  assert.match(banner, /class="rule-fired"/);
  assert.match(banner, /Rule fired: the one verified rule \(MPEDA, dissolved oxygen\)\. Why: the confirmed reading 2\.8 mg\/L is below 4 ppm/);
  assert.doesNotMatch(panel(false), /rule-fired|Rule fired/);
});

test("step indicator: the seven steps, numbered, the current one highlighted", () => {
  const stages = ["Report", "Recall", "Investigate", "Measure", "Guide", "Save", "Follow up"].map((en) => ({ en, te: en }));
  const html = plain(renderToString(h(StepIndicator, { stages, current: 3 })));
  assert.match(html, /Step 4 of 7: <b>Measure<\/b>/);
  assert.equal((html.match(/<li/g) ?? []).length, 7);
  assert.equal((html.match(/aria-current="step"/g) ?? []).length, 1);
  assert.match(html, /class="now" aria-current="step"><span class="step-num">4<\/span>/);
  assert.equal((html.match(/class="past"/g) ?? []).length, 3);
});

test("Judge view is display only: it never touches the voice, listening or demo mode", () => {
  for (const f of ["../judge.ts", "../components/Judge.tsx", "../mpedaRule.ts"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.doesNotMatch(src, /speech\/|Recognizer|Speaker|setDemo|useConversation|fetch\(/, f);
  }
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  // the toggle only sets the Judge flag; the Conversation screen gets the same recognizer and speaker as before
  assert.match(app, /<JudgeToggle on=\{judge\} onChange=\{setJudge\} \/>/);
  assert.doesNotMatch(app, /judge[^\n]*(recognizer|speaker|setDemo)/i);
});
