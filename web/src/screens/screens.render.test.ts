// The phone-test changes to the screens, checked by rendering the real components to HTML
// (React's renderToString; .tsx is transpiled by web/test/tsx-loader.mjs with the project's TypeScript).
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import type { AppConfig, Concern, PondOverview } from "../../../shared/types.ts";
import { assess } from "../../../shared/engine/guidance.ts";

register(new URL("../../test/tsx-loader.mjs", import.meta.url));
const { Home } = await import("./Home.tsx");
const { Entry } = await import("./Diary.tsx");
const { BottomNav, DiaryPicker, navTab } = await import("../components/BottomNav.tsx");
const { GuidancePanel } = await import("../components/GuidancePanel.tsx");
const { TECH_LABEL, READING_SOURCE } = await import("../../../shared/engine/aftercall.ts");

const pond = (n: number): PondOverview => ({
  id: `pond-${n}`, number: n, nameEn: `Pond ${n}`, nameTe: `చెరువు ${n}`, sideEn: "East", sideTe: "తూర్పు", cropDay: 40, isSample: true,
  lastDo: null, lastFeed: null, lastConcern: null, openConcerns: 0,
});
const config = (recorder: boolean): AppConfig => ({ speechProvider: "browser", sarvamKeySet: false, today: "2026-11-30", dayOffset: 0, recorder });
const noop = () => {};
const home = (over: { recorder?: boolean; followups?: Concern[] } = {}) =>
  renderToString(h(Home, {
    config: config(over.recorder ?? false), ponds: [pond(1), pond(2)], followups: over.followups ?? [], selectedPondId: null,
    onSelectPond: noop, onMic: noop, onAfterCall: noop, onChecklist: noop, openTasks: 0, onFollowUp: noop, onOpenDiary: noop,
    onResetDemo: noop, onNextDay: noop, onPrevDay: noop, busy: false,
  }));
const before = (html: string, marker: string) => html.slice(0, html.indexOf(marker));
const inside = (html: string, open: string, close: string) => {
  const a = html.indexOf(open);
  return html.slice(a, html.indexOf(close, a));
};

// ---- 2. Demo tools ----

test("Home: the demo date tile has a back and a forward arrow; back is disabled at the real today; Reset demo stays in closed Demo tools", () => {
  const html = home();
  const top = before(html, "mic-big");
  assert.match(top, /Demo date: <strong>/);
  assert.match(top, /class="date-arrow"[^>]*aria-label="Back one day \(not before today\)"/);
  assert.match(top, /class="date-arrow" disabled=""[^>]*aria-label="Back one day/, "back disabled at today");
  assert.match(top, /class="date-arrow"[^>]*aria-label="Forward one day"/);
  assert.doesNotMatch(top, /aria-label="Forward one day"[^>]*disabled/);
  assert.doesNotMatch(html, /Simulate next day|next-day-btn/, "the old button is gone everywhere");
  assert.doesNotMatch(top, /Reset demo/, "no Reset at the top");
  assert.match(html, /<details class="demo-tools">/);
  assert.doesNotMatch(html, /<details class="demo-tools" open/, "closed by default");
  const tools = inside(html, '<details class="demo-tools">', "</details>");
  assert.match(tools, /Reset demo/);
  assert.match(tools, /use the ← → arrows at the top/);
  // a day ahead: the back arrow is enabled
  const ahead = renderToString(h(Home, {
    config: { ...config(false), today: "2026-12-01", dayOffset: 1 }, ponds: [pond(1)], followups: [], selectedPondId: null,
    onSelectPond: noop, onMic: noop, onAfterCall: noop, onChecklist: noop, openTasks: 0, onFollowUp: noop, onOpenDiary: noop,
    onResetDemo: noop, onNextDay: noop, onPrevDay: noop, busy: false,
  }));
  assert.doesNotMatch(ahead, /class="date-arrow" disabled=""[^>]*aria-label="Back one day/);
});

test("Home: a follow-up reported today points to the forward arrow; one reported after the selected date is later-dated, not offered", () => {
  const today: Concern = { id: 1, pondId: "pond-2", openedAt: "2026-11-30T09:00:00.000Z", status: "open", symptoms: [], summaryEn: "Off-feed", summaryTe: "మేత తినడం లేదు", closedAt: null, isSample: false };
  const html = home({ followups: [today] });
  assert.match(inside(html, "followup-hint", "</div>"), /tap the → arrow on the demo date at the top/);
  assert.match(html, /Check in now/);
  const later: Concern = { ...today, id: 2, openedAt: "2026-12-02T09:00:00.000Z" };
  const h2 = home({ followups: [later] });
  assert.match(h2, /Later-dated: after the demo date/);
  assert.match(h2, /class="followup-card later" disabled=""/);
  assert.match(h2, /Not due on this date/);
  assert.doesNotMatch(h2, /Check in now/);
  const earlier: Concern = { ...today, id: 3, openedAt: "2026-11-28T09:00:00.000Z" };
  const h3 = home({ followups: [earlier] });
  assert.doesNotMatch(h3, /followup-hint|Later-dated/, "due: no hint, no mark");
  assert.match(h3, /Check in now/);
});

// ---- 3. Open diary button and bottom navigation ----

test("Home: Open diary is a full-width button on each pond card", () => {
  const html = home();
  assert.equal((html.match(/class="diary-btn"/g) ?? []).length, 2);
  assert.doesNotMatch(html, /class="link-btn"[^>]*>[^<]*<span[^>]*>[^<]*డైరీ/);
});

test("bottom navigation: Home, Diary and After the call, with the current screen marked", () => {
  const html = renderToString(h(BottomNav, { active: "diary", onHome: noop, onDiary: noop, onAfterCall: noop }));
  for (const label of ["Home", "Diary", "After the call"]) assert.match(html, new RegExp(`>${label}<`));
  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
  assert.match(html, /class="nav-tab active"[^>]*aria-current="page"[^>]*>.*?Diary/);
  assert.equal(navTab({ name: "home" }), "home");
  assert.equal(navTab({ name: "diary" }), "diary");
  assert.equal(navTab({ name: "summary" }), "diary");
  assert.equal(navTab({ name: "diaryPick" }), "diary");
  assert.equal(navTab({ name: "conversation", mode: "aftercall" }), "aftercall");
  assert.equal(navTab({ name: "conversation", mode: "emergency" }), null);
  const pick = renderToString(h(DiaryPicker, { ponds: [pond(1), pond(2)], onPick: noop }));
  assert.equal((pick.match(/class="diary-btn"/g) ?? []).length, 2);
});

// ---- 4. the clip recorder link ----

test("Home: the Record Telugu voice clips link shows only in recorder mode, never on the live site", () => {
  assert.doesNotMatch(home({ recorder: false }), /Record Telugu voice clips|#\/record/);
  assert.match(home({ recorder: true }), /Record Telugu voice clips/);
});

// ---- 5. wording ----

test("warning: MPEDA's recommended range and AquaRakshak's own urgent label are shown separately", () => {
  const reading = { param: "do" as const, value: 2.8, unit: "mg/L" as const, takenAt: "2026-11-30T09:00:00.000Z" };
  const html = renderToString(h(GuidancePanel, { g: { reported: [], measured: [assess(reading)], next: [], doLow: true } }));
  const label = inside(html, 'class="urgent-banner"', "</div>").replace(/<!-- -->/g, "");
  const mpeda = inside(html, 'class="mpeda-box"', "</div>");
  assert.match(label, /AquaRakshak urgent label/);
  assert.match(label, /Your reading 2\.8 mg\/L is below MPEDA(&#x27;|')s 4 ppm, so AquaRakshak marks it urgent/);
  assert.doesNotMatch(label, /MPEDA recommendation|4–6/);
  assert.match(mpeda, /MPEDA recommendation/);
  assert.match(mpeda, /4–6 ppm \(mg\/L\) recommended; aeration advised below 4 ppm/);
  assert.match(mpeda, /href="https:\/\/mpeda\.gov\.in/);
  assert.doesNotMatch(mpeda, /AquaRakshak/);
  assert.match(html.replace(/<!-- -->/g, ""), /Readings: told by the farmer, read from the meter/);
  // DO not low: no urgent label, the MPEDA range is still shown
  const ok = renderToString(h(GuidancePanel, { g: { reported: [], measured: [assess({ ...reading, value: 5.1 })], next: [], doLow: false } }));
  assert.doesNotMatch(ok, /urgent-banner/);
  assert.match(ok, /MPEDA recommendation/);
});

test("diary wording: readings 'told by the farmer, read from the meter'; After the call 'farmer's recollection ... not verified'", () => {
  const reading = renderToString(h(Entry, { item: { at: "2026-11-30T09:00:00.000Z", kind: "reading", pondId: "pond-2", isSample: false, data: { param: "do", value: 2.8, unit: "mg/L", source: "farmer" } }, onSummary: noop }));
  assert.match(reading, /told by the farmer, read from the meter/);
  assert.doesNotMatch(reading, /confirmed by farmer/);
  const step = renderToString(h(Entry, { item: { at: "2026-11-30T09:00:00.000Z", kind: "technician", pondId: "pond-2", isSample: false, data: { text: "ఏరేటర్ నడపండి", kind: "action" } }, onSummary: noop }));
  assert.match(step, /Farmer(&#x27;|')s recollection of the technician(&#x27;|')s advice, not verified/);
  assert.doesNotMatch(step, /Technician said|independently/);
  assert.equal(TECH_LABEL.en, "Farmer's recollection of the technician's advice, not verified");
  assert.equal(READING_SOURCE.en, "told by the farmer, read from the meter");
});

test("pond card: a last reading or feed dated after the selected demo date is marked later-dated", async () => {
  const { PondCard } = await import("../components/PondCard.tsx");
  const p = { ...pond(2), lastDo: { value: 2.8, unit: "mg/L", takenAt: "2026-12-02T04:00:00.000Z" }, lastFeed: { date: "2026-11-29", qtyKg: 24 } } as unknown as PondOverview;
  const at = (today: string) => renderToString(h(PondCard, { pond: p, today, selected: false, onSelect: noop }));
  assert.equal((at("2026-11-30").match(/Later-dated/g) ?? []).length, 1, "only the reading dated after 30 Nov");
  assert.equal((at("2026-12-02").match(/Later-dated/g) ?? []).length, 0, "nothing later than 2 Dec");
});
