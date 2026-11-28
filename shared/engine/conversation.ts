// The conversation is a deterministic state machine. Program logic alone decides step order, number
// parsing, units, thresholds, confirmation and saving. Same session + same input → same reply.

import type { Concern, Param, PondOverview, Unit } from "../types.ts";
import { isPossible, UNITS_FOR } from "../safety.ts";
import { detectFeedKg, detectIntent, detectParam, detectPond, detectReadings, detectSinceDays, detectSymptoms, detectUnit, yesNo, type HeardReading } from "../nlu/understand.ts";
import { normalize } from "../nlu/text.ts";
import { L, PARAM_EN, confirmFeed, confirmPond, confirmReading, followupIntro, heardReading, line, paramTe, plain, recall, whichPond, type Line } from "../speech/lines.ts";
import { buildGuidance, type ConfirmedReading, type Guidance } from "./guidance.ts";

export type Step =
  | "report" | "confirm_pond" | "ask_pond" | "ask_since" | "ask_feed" | "confirm_feed" | "ask_tested"
  | "ask_reading" | "ask_param" | "ask_unit" | "confirm_reading" | "ask_more" | "ask_save" | "saving" | "save_retry"
  | "fu_feeding" | "fu_measured" | "done";

export interface PendingReading {
  param: Param | null;
  value: number | null;
  unit: Unit | null;
}

export interface Session {
  mode: "emergency" | "followup";
  step: Step;
  pondId: string | null;
  candidatePondId: string | null;
  report: { text: string; symptoms: string[] } | null;
  since: { text: string; days: number | null } | null;
  feed: { text: string; kg: number | null } | null;
  pendingFeedKg: number | null;
  tested: boolean | null;
  pending: PendingReading | null;
  queue: PendingReading[];
  readings: ConfirmedReading[];
  failures: number;
  concernId: number | null;
  feedingImproved: boolean | null;
  guidance: Guidance | null;
  savedId: number | null;
  outcome: "saved" | "not_saved" | "cancelled" | null;
}

export interface Ctx {
  ponds: PondOverview[];
  now: string; // ISO timestamp of the demo clock
  today: string; // YYYY-MM-DD of the demo clock
}

export type Input =
  | { type: "heard"; text: string }
  | { type: "nothing_heard" }
  | { type: "tap"; value: string }
  | { type: "save_result"; ok: boolean; id?: number };

export interface Button {
  value: string;
  te: string;
  en: string;
  kind?: "yes" | "no" | "neutral";
}

export interface SessionPayload {
  pondId: string;
  report: { text: string; symptoms: string[] } | null;
  since: { text: string; days: number | null } | null;
  feed: { text: string; kg: number | null } | null;
  tested: boolean | null;
  readings: ConfirmedReading[];
}

export interface FollowupPayload {
  pondId: string;
  concernId: number;
  feedingImproved: boolean | null;
  readings: ConfirmedReading[];
}

export type Effect = { type: "save_session"; payload: SessionPayload } | { type: "save_followup"; payload: FollowupPayload };

export interface Reply {
  session: Session;
  say: Line[];
  buttons: Button[];
  /** Start listening after the lines are spoken. */
  listen: boolean;
  effect: Effect | null;
}

// ---------- helpers ----------

const BTN_YES: Button = { value: "yes", te: "అవును", en: "Yes", kind: "yes" };
const BTN_NO: Button = { value: "no", te: "కాదు", en: "No", kind: "no" };
const BTN_SKIP: Button = { value: "skip", te: "తర్వాత", en: "Skip / later", kind: "neutral" };
const UNIT_BTNS: Button[] = [
  { value: "unit:mg/L", te: "ఎం జి పర్ లీటర్", en: "mg/L" },
  { value: "unit:ppm", te: "పి పి ఎం", en: "ppm" },
];
const PARAM_BTNS: Button[] = [
  { value: "param:do", te: "ఆక్సిజన్", en: "Oxygen (DO)" },
  { value: "param:ph", te: "పీహెచ్", en: "pH" },
  { value: "param:temp", te: "నీటి వేడి", en: "Temperature" },
  { value: "param:salinity", te: "సెలినిటీ", en: "Salinity" },
];

const YES_NO_STEPS: Step[] = ["confirm_pond", "confirm_feed", "ask_tested", "confirm_reading", "ask_more", "ask_save", "save_retry", "fu_feeding", "fu_measured"];
/** Steps where only a clear yes (or a tap) is accepted: anything that saves or fixes a number. */
const STRONG_YES_STEPS: Step[] = ["confirm_feed", "confirm_reading", "ask_save", "save_retry"];

export function newSession(mode: Session["mode"] = "emergency"): Session {
  return {
    mode, step: "report", pondId: null, candidatePondId: null, report: null, since: null, feed: null, pendingFeedKg: null,
    tested: null, pending: null, queue: [], readings: [], failures: 0, concernId: null, feedingImproved: null, guidance: null,
    savedId: null, outcome: null,
  };
}

const pondOf = (ctx: Ctx, id: string | null) => ctx.ponds.find((p) => p.id === id) ?? null;

function buttonsFor(s: Session, ctx: Ctx, force = false): Button[] {
  if (s.step === "ask_unit") return UNIT_BTNS;
  if (s.step === "ask_param") return PARAM_BTNS;
  const offer = force || s.failures >= 2;
  if (!offer) return [];
  if (YES_NO_STEPS.includes(s.step)) return [BTN_YES, BTN_NO];
  if (s.step === "ask_pond") return ctx.ponds.map((p) => ({ value: `pond:${p.id}`, te: p.nameTe, en: p.nameEn }));
  if (s.step === "ask_reading" || s.step === "ask_since" || s.step === "ask_feed") return [BTN_SKIP];
  return [];
}

/** The question for the current step, used to re-ask after noise, silence or a refusal. */
function prompt(s: Session, ctx: Ctx): Line[] {
  const pond = pondOf(ctx, s.pondId ?? s.candidatePondId);
  switch (s.step) {
    case "report": return [line(L.askReport)];
    case "confirm_pond": return pond ? [confirmPond(pond)] : [whichPond(ctx.ponds)];
    case "ask_pond": return [whichPond(ctx.ponds)];
    case "ask_since": return [line(L.qSince)];
    case "ask_feed": return [line(L.qFeed)];
    case "confirm_feed": return s.pendingFeedKg !== null ? [confirmFeed(s.pendingFeedKg)] : [line(L.qFeed)];
    case "ask_tested": return [line(L.qTested)];
    case "ask_reading":
      return s.pending?.param && s.pending.value === null
        ? [plain("q_value_for", `${paramTe(s.pending.param)} విలువ ఎంత?`, `What is the ${PARAM_EN[s.pending.param]} value?`)]
        : [line(L.qReading)];
    case "ask_param": return [line(L.qParam)];
    case "ask_unit": return [line(L.qUnit)];
    case "confirm_reading": {
      const p = s.pending;
      return pond && p?.param && p.value !== null && p.unit ? [confirmReading(pond, p.param, p.value, p.unit, ctx.now)] : [line(L.qReading)];
    }
    case "ask_more": return [line(L.qMore)];
    case "ask_save": return [line(s.mode === "followup" ? L.qFuSave : L.qSave)];
    case "save_retry": return [line(L.saveFailed)];
    case "fu_feeding": return [line(L.qFuFeeding)];
    case "fu_measured": return [line(L.qFuMeasured)];
    default: return [];
  }
}

function reply(s: Session, ctx: Ctx, say: Line[], effect: Effect | null = null): Reply {
  const listen = s.step !== "done" && s.step !== "saving";
  return { session: s, say, buttons: buttonsFor(s, ctx), listen, effect };
}

/** Move to a step and ask its question. Resets the failure count. */
function goto(s: Session, ctx: Ctx, step: Step, before: Line[] = [], effect: Effect | null = null): Reply {
  const next = { ...s, step, failures: 0 };
  return reply(next, ctx, [...before, ...prompt(next, ctx)], effect);
}

/** The farmer was not understood: say so, ask again, and offer buttons after two failures. */
function retry(s: Session, ctx: Ctx, why: Line): Reply {
  const next = { ...s, failures: s.failures + 1 };
  const extra = next.failures >= 2 && buttonsFor(next, ctx).length ? [line(L.buttonsOffer)] : [];
  return reply(next, ctx, [why, ...prompt(next, ctx), ...extra]);
}

// ---------- start ----------

export function start(ctx: Ctx, opts: { mode?: Session["mode"]; pondId?: string | null; concern?: Concern } = {}): Reply {
  const s = newSession(opts.mode ?? "emergency");
  if (s.mode === "followup" && opts.concern) {
    const pond = pondOf(ctx, opts.concern.pondId);
    if (!pond) throw new Error("follow-up pond not found");
    const fs: Session = { ...s, pondId: pond.id, concernId: opts.concern.id, step: "fu_feeding" };
    return reply(fs, ctx, [followupIntro(pond, opts.concern.openedAt, opts.concern.summaryTe, opts.concern.summaryEn, ctx.today), ...prompt(fs, ctx)]);
  }
  return reply({ ...s, candidatePondId: opts.pondId ?? null }, ctx, prompt(s, ctx));
}

// ---------- step ----------

export function step(s: Session, input: Input, ctx: Ctx): Reply {
  if (s.step === "done") return reply(s, ctx, []);

  if (input.type === "save_result") {
    if (s.step !== "saving") return reply(s, ctx, []);
    if (!input.ok) return goto(s, ctx, "save_retry");
    const done: Session = { ...s, step: "done", savedId: input.id ?? null, outcome: "saved", failures: 0 };
    if (s.mode === "followup") {
      const closed = s.feedingImproved === true && !(s.guidance?.doLow ?? false);
      return reply(done, ctx, [line(closed ? L.fuClosed : L.fuOpen)]);
    }
    return reply(done, ctx, [line(L.saved), line(L.summaryReady)]);
  }
  if (s.step === "saving") return reply(s, ctx, []); // ignore speech while saving

  if (input.type === "nothing_heard") return retry(s, ctx, line(L.notHeard));

  // Taps from buttons
  if (input.type === "tap") return onTap(s, input.value, ctx);

  const text = input.text.trim();
  if (!normalize(text)) return retry(s, ctx, line(L.notHeard));

  const intent = detectIntent(text);
  if (intent === "medical") return reply(s, ctx, [line(L.medical), ...prompt(s, ctx)]);
  if (intent === "cancel") return reply({ ...s, step: "done", outcome: "cancelled" }, ctx, [line(L.cancelled)]);
  if (intent === "repeat") return reply(s, ctx, prompt(s, ctx));

  return onHeard(s, text, intent, ctx);
}

function onTap(s: Session, value: string, ctx: Ctx): Reply {
  if (value === "yes" || value === "no") return onYesNo(s, value === "yes" ? "yes" : "no", "", ctx);
  if (value === "skip") return onHeard(s, "", "skip", ctx);
  if (value.startsWith("pond:") && (s.step === "ask_pond" || s.step === "confirm_pond")) {
    return choosePond(s, value.slice(5), ctx);
  }
  if (value.startsWith("unit:") && s.step === "ask_unit") return setUnit(s, value.slice(5) as Unit, ctx);
  if (value.startsWith("param:") && s.step === "ask_param") return setParam(s, value.slice(6) as Param, ctx);
  return reply(s, ctx, prompt(s, ctx));
}

function choosePond(s: Session, pondId: string, ctx: Ctx): Reply {
  const pond = pondOf(ctx, pondId);
  if (!pond) return retry(s, ctx, line(L.notHeard));
  const next: Session = { ...s, pondId: pond.id, candidatePondId: pond.id };
  const history = recall({ pond, lastFeed: pond.lastFeed, lastDo: pond.lastDo, lastConcern: pond.lastConcern }, ctx.today);
  return goto(next, ctx, "ask_since", history);
}

function onHeard(s: Session, text: string, intent: ReturnType<typeof detectIntent>, ctx: Ctx): Reply {
  switch (s.step) {
    case "report": {
      const symptoms = detectSymptoms(text);
      const pm = detectPond(text, ctx.ponds);
      const next: Session = { ...s, report: { text, symptoms } };
      if (pm.kind === "one") return goto({ ...next, candidatePondId: pm.id }, ctx, "confirm_pond");
      if (pm.kind === "none" && s.candidatePondId) return goto(next, ctx, "confirm_pond");
      return goto({ ...next, candidatePondId: null }, ctx, "ask_pond");
    }
    case "ask_pond": {
      const pm = detectPond(text, ctx.ponds, true);
      if (pm.kind === "one") return choosePond(s, pm.id, ctx);
      return retry(s, ctx, line(L.notHeard));
    }
    case "ask_since": {
      if (intent === "skip" || !text) return goto({ ...s, since: { text: text || "—", days: null } }, ctx, "ask_feed", [line(L.heardOk)]);
      return goto({ ...s, since: { text, days: detectSinceDays(text) } }, ctx, "ask_feed", [line(L.heardOk)]);
    }
    case "ask_feed": {
      if (intent === "skip" || !text) return goto({ ...s, feed: { text: text || "—", kg: null } }, ctx, "ask_tested", [line(L.heardOk)]);
      const v = detectFeedKg(text);
      if (v.kind === "ambiguous") return retry(s, ctx, line(L.ambiguous));
      if (v.kind === "one") {
        if (!(v.value > 0 && v.value < 1000)) return retry(s, ctx, line(L.impossible));
        return goto({ ...s, pendingFeedKg: v.value, feed: { text, kg: null } }, ctx, "confirm_feed");
      }
      // No number: keep the farmer's own words, never a guessed amount.
      return goto({ ...s, feed: { text, kg: null } }, ctx, "ask_tested", [line(L.heardOk)]);
    }
    case "ask_reading": {
      if (intent === "skip" || !text) return finishReadings(s, ctx);
      return takeReadings(s, detectReadings(text), ctx);
    }
    case "ask_param": {
      const p = detectParam(text);
      return p ? setParam(s, p, ctx) : retry(s, ctx, line(L.notHeard));
    }
    case "ask_unit": {
      const u = detectUnit(text);
      return u ? setUnit(s, u, ctx) : retry(s, ctx, line(L.notHeard));
    }
    case "ask_tested":
    case "ask_more":
    case "fu_measured": {
      // A reading spoken straight away ("ఆక్సిజన్ 2.8") is taken as a yes plus the reading.
      const heard = detectReadings(text).filter((r) => r.value.kind !== "none");
      if (heard.length && yesNo(text) !== "no") return takeReadings({ ...s, tested: s.step === "ask_tested" ? true : s.tested }, heard, ctx);
      break;
    }
    case "confirm_reading": {
      // "కాదు, 2.6" → correction for the same parameter
      if (yesNo(text) === "no") {
        const heard = detectReadings(text).filter((r) => r.value.kind !== "none");
        if (heard.length) {
          const prev = s.pending;
          const fixed = heard.map((r) => {
            const param = r.param ?? prev?.param ?? null;
            // same reading corrected: keep the unit the farmer already confirmed
            return { ...r, param, unit: r.unit ?? (prev && param === prev.param ? prev.unit : null) };
          });
          return takeReadings({ ...s, pending: null }, fixed, ctx);
        }
      }
      break;
    }
    case "confirm_pond": {
      const pm = detectPond(text, ctx.ponds);
      if (pm.kind === "one" && pm.id !== s.candidatePondId) return goto({ ...s, candidatePondId: pm.id }, ctx, "confirm_pond");
      break;
    }
    case "confirm_feed": {
      if (yesNo(text) === "no") {
        const v = detectFeedKg(text);
        if (v.kind === "one" && v.value > 0 && v.value < 1000) return goto({ ...s, pendingFeedKg: v.value }, ctx, "confirm_feed");
      }
      break;
    }
  }
  if (YES_NO_STEPS.includes(s.step)) {
    const yn = yesNo(text);
    if (yn === null) return retry(s, ctx, line(L.notHeard));
    return onYesNo(s, yn, text, ctx);
  }
  return retry(s, ctx, line(L.notHeard));
}

function onYesNo(s: Session, yn: "yes" | "weak_yes" | "no", _text: string, ctx: Ctx): Reply {
  if (yn === "weak_yes" && STRONG_YES_STEPS.includes(s.step)) return retry(s, ctx, line(L.needClearYes));
  const yes = yn !== "no";
  switch (s.step) {
    case "confirm_pond":
      return yes && s.candidatePondId ? choosePond(s, s.candidatePondId, ctx) : goto({ ...s, candidatePondId: null }, ctx, "ask_pond");
    case "confirm_feed":
      if (yes) return goto({ ...s, feed: { text: s.feed?.text ?? "", kg: s.pendingFeedKg }, pendingFeedKg: null }, ctx, "ask_tested", [line(L.noted)]);
      return goto({ ...s, pendingFeedKg: null }, ctx, "ask_feed");
    case "ask_tested": {
      if (yes) return goto({ ...s, tested: true }, ctx, "ask_reading");
      // "Please measure now and tell me the value, or say later" already asks the question.
      const r = goto({ ...s, tested: false }, ctx, "ask_reading");
      return { ...r, say: [line(L.measureNow)] };
    }
    case "confirm_reading": {
      const p = s.pending;
      if (!yes || !p?.param || p.value === null || !p.unit) return goto({ ...s, pending: p?.param ? { param: p.param, value: null, unit: null } : null }, ctx, "ask_reading");
      const confirmed: ConfirmedReading = { param: p.param, value: p.value, unit: p.unit, takenAt: ctx.now };
      const next: Session = { ...s, readings: [...s.readings, confirmed], pending: null };
      if (next.queue.length) {
        const [head, ...rest] = next.queue;
        return advancePending({ ...next, queue: rest }, head, ctx, [line(L.noted)]);
      }
      return goto(next, ctx, "ask_more", [line(L.noted)]);
    }
    case "ask_more":
      return yes ? goto(s, ctx, "ask_reading") : finishReadings(s, ctx);
    case "ask_save":
    case "save_retry": {
      if (!yes) return reply({ ...s, step: "done", outcome: "not_saved", failures: 0 }, ctx, [line(L.notSaved)]);
      const pondId = s.pondId!;
      const effect: Effect =
        s.mode === "followup"
          ? { type: "save_followup", payload: { pondId, concernId: s.concernId!, feedingImproved: s.feedingImproved, readings: s.readings } }
          : { type: "save_session", payload: { pondId, report: s.report, since: s.since, feed: s.feed, tested: s.tested, readings: s.readings } };
      return reply({ ...s, step: "saving", failures: 0 }, ctx, [line(L.saving)], effect);
    }
    case "fu_feeding":
      return goto({ ...s, feedingImproved: yes }, ctx, "fu_measured", [line(yes ? L.fuImproved : L.fuNotImproved)]);
    case "fu_measured":
      return yes ? goto(s, ctx, "ask_reading") : finishReadings(s, ctx);
    default:
      return reply(s, ctx, prompt(s, ctx));
  }
}

// ---------- readings ----------

function takeReadings(s: Session, heard: HeardReading[], ctx: Ctx): Reply {
  const usable = heard.filter((r) => r.value.kind !== "none" || r.param);
  if (!usable.length) return retry({ ...s, step: "ask_reading" }, ctx, line(L.noNumber));
  const [first, ...rest] = usable;
  if (first.value.kind === "ambiguous") return retry({ ...s, step: "ask_reading", pending: first.param ? { param: first.param, value: null, unit: null } : s.pending }, ctx, line(L.ambiguous));
  if (first.value.kind === "none") {
    // a parameter without a value: ask for the value
    return goto({ ...s, pending: { param: first.param, value: null, unit: null } }, ctx, "ask_reading");
  }
  const queue = rest
    .filter((r) => r.value.kind === "one" && r.param)
    .map((r) => ({ param: r.param, value: r.value.kind === "one" ? r.value.value : null, unit: r.unit }));
  const param = first.param ?? (s.pending?.value === null ? s.pending?.param ?? null : null);
  return advancePending({ ...s, queue: [...queue, ...s.queue] }, { param, value: first.value.value, unit: first.unit }, ctx);
}

/** Validate a heard value, then ask for whatever is missing: parameter, unit, confirmation. */
function advancePending(s: Session, p: PendingReading, ctx: Ctx, before: Line[] = []): Reply {
  if (p.param && p.value !== null && !isPossible(p.param, p.value)) {
    return retry({ ...s, step: "ask_reading", pending: { param: p.param, value: null, unit: null } }, ctx, line(L.impossible));
  }
  if (!p.param) return goto({ ...s, pending: p }, ctx, "ask_param", [...before, ...(p.value !== null ? [heardReading(null, p.value)] : [])]);
  const units = UNITS_FOR[p.param];
  const unit = p.unit && units.includes(p.unit) ? p.unit : units.length === 1 ? units[0] : null;
  const pending = { ...p, unit };
  if (!unit) return goto({ ...s, pending }, ctx, "ask_unit", [...before, heardReading(p.param, p.value!)]);
  return goto({ ...s, pending }, ctx, "confirm_reading", before);
}

function setParam(s: Session, param: Param, ctx: Ctx): Reply {
  if (!s.pending || s.pending.value === null) return goto({ ...s, pending: { param, value: null, unit: null } }, ctx, "ask_reading");
  return advancePending(s, { ...s.pending, param }, ctx);
}

function setUnit(s: Session, unit: Unit, ctx: Ctx): Reply {
  if (!s.pending?.param || s.pending.value === null) return goto(s, ctx, "ask_reading");
  if (!UNITS_FOR[s.pending.param].includes(unit)) return retry(s, ctx, line(L.notHeard));
  return goto({ ...s, pending: { ...s.pending, unit } }, ctx, "confirm_reading");
}

// ---------- guidance and save ----------

function finishReadings(s: Session, ctx: Ctx): Reply {
  const guidance = buildGuidance({
    reportText: s.mode === "followup" ? null : s.report?.text ?? null,
    symptoms: s.mode === "followup" ? [] : s.report?.symptoms ?? [],
    sinceText: s.since?.text ?? null,
    feedKg: s.feed?.kg ?? null,
    feedText: s.feed?.text ?? null,
    readings: s.readings,
  });
  const next: Session = { ...s, guidance, pending: null, queue: [] };
  return goto(next, ctx, "ask_save", guidanceLines(guidance, s.mode));
}

/** What is spoken for the guidance. The screen shows the same three sections separately. */
export function guidanceLines(g: Guidance, mode: Session["mode"]): Line[] {
  const out: Line[] = [];
  if (mode === "emergency" && g.reported.length) out.push(line(L.reportedHead), ...g.reported);
  out.push(line(L.measuredHead), ...(g.measuredLines.length ? g.measuredLines : [line(L.nothingMeasured)]));
  out.push(line(L.nextHead), ...g.next);
  return out;
}

export { buildGuidance };
