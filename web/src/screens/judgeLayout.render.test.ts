// Judge view layout, from phone testing: sample answers as the main control, a two-line tapped answer, no Demo mode
// link, a one-line status, no repeated choices, the After the call intro, the result buttons, an English-only step
// strip, no large gaps, and the same-day follow-up. Telugu mode is unchanged.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import type { AppConfig, Concern, PondOverview } from "../../../shared/types.ts";
import type { Session } from "../../../shared/engine/conversation.ts";

register(new URL("../../test/tsx-loader.mjs", import.meta.url));
const { TurnView } = await import("./Conversation.tsx");
const { Home } = await import("./Home.tsx");
const { JudgeContext } = await import("../judge.ts");
const { judgeSamples } = await import("../conversation/judgeSamples.ts");

const plain = (html: string) => html.replace(/<!-- -->/g, "").replace(/&#x27;/g, "'");
const noop = () => {};
const conversation = readFileSync(new URL("./Conversation.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const judgeBranch = conversation.slice(conversation.indexOf("{!done && judge ? ("), conversation.indexOf(") : !done ? ("));
const teluguBranch = conversation.slice(conversation.indexOf(") : !done ? ("), conversation.indexOf('<div className="done-actions">'));

test("1. Judge view: 'Choose a sample answer to continue' chips first, the mic under them as secondary, 'or speak in Telugu'", () => {
  const dock = conversation.slice(conversation.indexOf("ref={dockRef}>"));
  assert.ok(dock.indexOf("Choose a sample answer to continue") < dock.indexOf("{!done && judge ? ("), "chips before the mic");
  assert.match(judgeBranch, /className="en mic-alt-label">or speak in Telugu</);
  // chips: at least 44 px tall, English large with Telugu under it, wrapping onto rows, no sideways scrolling
  assert.match(css, /\.judge \.judge-samples-list \{ flex-wrap: wrap; overflow-x: visible;/);
  assert.match(css, /\.judge \.sample-answer \{\s*flex: 0 1 auto; max-width: 100%; min-height: 44px;/);
  assert.match(css, /\.judge \.sample-answer \.en \{ font-size: var\(--fs-md\); font-weight: 800;/);
  assert.match(css, /\.judge \.sample-answer \[lang="te"\] \{ font-size: var\(--fs-sm\) !important;/);
  // the mic is the smaller, outlined one in Judge view
  assert.match(css, /\.judge \.judge-mic \.mic-mid:not\(\.listening\) \{ width: 52px; height: 52px;/);
});

const before = (o: Partial<Session> = {}) => ({ step: "confirm_pond", ...o }) as unknown as Session;
const demoTurn = { id: 3, who: "farmer" as const, text: "అవును", source: "demo" as const, before: before(), gloss: "Yes" };

test("2. Judge view: a tapped answer is two lines (English, Telugu) with one small Tapped tag and no Edit; Telugu mode unchanged", () => {
  const props = { turn: demoTurn, editable: true, editing: null, onEdit: noop, onCancelEdit: noop, onSubmitEdit: noop };
  const judge = plain(renderToString(h(TurnView, { ...props, judge: true })));
  assert.match(judge, /^<div class="bubble farmer src-demo tapped"><span class="tapped-line"><span class="en tapped-en">Yes<\/span><span class="tapped-tag">Tapped<\/span><\/span><span class="said" lang="te">అవును<\/span><\/div>$/);
  assert.equal((judge.match(/Tapped/g) ?? []).length, 1);
  assert.doesNotMatch(judge, /Edit|edit-btn|demo mode/);
  // Telugu mode: as before (the source label and Edit)
  const te = plain(renderToString(h(TurnView, { ...props, judge: false })));
  assert.match(te, /tapped sample phrase \(demo mode\), not spoken/);
  assert.match(te, /class="edit-btn"/);
});

test("3. Judge view: no Demo mode link; Telugu mode keeps it", () => {
  assert.doesNotMatch(judgeBranch, /Demo mode/);
  assert.match(teluguBranch, />\s*Demo mode\s*</);
});

test("4. Judge view: the status box is full width, on one line", () => {
  assert.match(judgeBranch, /<div className=\{`mic-status \$\{micState\}`\} role="status">/);
  assert.match(css, /\.judge \.judge-mic \{ display: grid;/);
  assert.match(css, /\.judge \.judge-mic \.mic-status \{ width: 100%; flex-direction: row;/);
  // the mic and its label are on their own row, above the status (not squeezed beside it)
  assert.ok(judgeBranch.indexOf('className="mic-alt"') < judgeBranch.indexOf("mic-status"));
});

test("5. steps that already show answer buttons do not repeat them as sample chips", () => {
  const units = [{ te: "ఎం జి పర్ లీటర్", en: "mg/L" }, { te: "పి పి ఎం", en: "ppm" }];
  assert.deepEqual(judgeSamples("ask_unit", true, false, [], units), [], "the unit step: only the mg/L and ppm buttons");
  const yesNo = [{ te: "అవును", en: "Yes" }, { te: "కాదు", en: "No" }];
  assert.deepEqual(judgeSamples("confirm_reading", true, false, [], yesNo).map((p) => p.en), ["No, 2.6 (correction)"], "only what the buttons do not offer");
  assert.equal(judgeSamples("ask_unit", true, false).length, 2, "no buttons: the chips");
  assert.match(conversation, /judgeSamples\(s\?\.step, judge, done, c\.used, c\.reply\?\.buttons \?\? \[\]\)/);
});

test("6. After the call intro: room after Start so it never covers the safety note (both modes); in Judge view Start grows to fit both lines", () => {
  assert.match(css, /\n\.aftercall-intro \{ padding-bottom: 64px; \}/, "both modes");
  assert.doesNotMatch(css, /\.judge \.aftercall-intro \{ padding-bottom/);
  assert.match(css, /\.judge \.aftercall-intro \.start-btn \{\s*height: auto; min-height: 64px;/);
});

test("7. Judge view: the answer area and the result buttons sit in the page, never under the bottom bar", () => {
  assert.match(css, /\.judge \.dock \{ position: static; box-shadow: none; \}/);
  assert.match(css, /\.judge \.dock\.done \{ position: static;/);
  assert.match(conversation, /<div className=\{`dock \$\{done \? "done" : ""\}`\} ref=\{dockRef\}>/);
  // the page keeps room for the bar below everything
  assert.match(css, /\.app-root \{ padding-bottom: calc\(var\(--nav-h, 84px\) \+ var\(--s2\)\); \}/);
});

test("8. Judge view: the seven-step strip in English only, labels on one line (two rows of four)", () => {
  assert.match(css, /\.judge \.step-indicator li \[lang="te"\] \{ display: none; \}/);
  assert.match(css, /\.judge \.step-indicator li \.en \{ white-space: nowrap;/);
  assert.match(css, /\.judge \.step-indicator ol \{ grid-template-columns: repeat\(4, 1fr\);/);
});

test("9. Judge view: no large empty gaps between the last message and the answer area", () => {
  assert.match(css, /\.judge \.convo \{ gap: var\(--s2\); \}/);
  assert.match(css, /\.judge \.transcript \{ padding-bottom: 0; \}/);
});

const pond: PondOverview = {
  id: "pond-2", number: 2, nameEn: "Pond 2", nameTe: "చెరువు 2", sideEn: "West", sideTe: "పడమర", cropDay: 40, isSample: true,
  lastDo: null, lastFeed: null, lastConcern: null, openConcerns: 1,
};
const config: AppConfig = { speechProvider: "browser", sarvamKeySet: false, today: "2026-11-30", dayOffset: 0, recorder: false };
const concern = (openedAt: string): Concern => ({ id: 1, pondId: "pond-2", openedAt, status: "open", symptoms: [], summaryEn: "Off-feed", summaryTe: "మేత తినడం లేదు", closedAt: null, isSample: false });
const home = (judge: boolean, c: Concern) =>
  plain(renderToString(h(JudgeContext.Provider, { value: judge }, h(Home, {
    config, ponds: [pond], followups: [c], selectedPondId: null, onMic: noop, onAfterCall: noop, onChecklist: noop, openTasks: 0,
    onFollowUp: noop, onResetDemo: noop, onNextDay: noop, onPrevDay: noop, busy: false,
  }))));

test("10. a concern reported on the same day shows only the hint, no Check in now, in both modes", () => {
  const today = concern("2026-11-30T09:00:00.000Z");
  const judge = home(true, today);
  assert.match(judge, /tap the → arrow on the demo date at the top/);
  assert.doesNotMatch(judge, /Check in now|checkin-btn/);
  const te = home(false, today);
  assert.match(te, /tap the → arrow on the demo date at the top/);
  assert.doesNotMatch(te, /Check in now|checkin-btn/, "Telugu mode too");
  // a concern from an earlier day: Check in now in both
  assert.match(home(true, concern("2026-11-28T09:00:00.000Z")), /Check in now/);
  assert.match(home(false, concern("2026-11-28T09:00:00.000Z")), /Check in now/);
});
