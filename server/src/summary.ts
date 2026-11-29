// Technician-ready summary: only reported and confirmed facts from the pond's own records.
// No interpretation, no disease names, no treatment.

import type { Db } from "./db.ts";
import type { Clock } from "./clock.ts";
import { HttpError } from "./errors.ts";
import { getPond, openConcerns, readingsFor, toConcern } from "./repo.ts";
import { SYMPTOMS } from "../../shared/nlu/lexicon.ts";
import { sinceEnglish } from "../../shared/nlu/understand.ts";
import type { ConfirmedReading } from "../../shared/engine/guidance.ts";
import { PARAM_EN } from "../../shared/speech/lines.ts";
import { assess } from "../../shared/engine/guidance.ts";
import { techSteps } from "./records.ts";

const isLowDo = (r: ConfirmedReading) => assess(r).status === "low";

const TZ = "Asia/Kolkata";
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: TZ });
const day = (date: string) => new Date(date + "T06:30:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: TZ });
const unitShow = (u: string) => (u === "pH" ? "" : ` ${u}`);

interface SessionPayloadStored {
  report: { text: string; symptoms: string[] } | null;
  since: { text: string; days: number | null } | null;
  feed: { text: string; kg: number | null } | null;
  tested: boolean | null;
  readings: ConfirmedReading[];
  guidance: { doLow: boolean };
}

export interface TechnicianSummary {
  pondId: string;
  title: string;
  sections: { heading: string; lines: string[] }[];
  text: string;
  hasLowDo: boolean;
}

export function technicianSummary(db: Db, v: string, clock: Clock, pondId: string, diaryId: number | null): TechnicianSummary {
  const pond = getPond(db, v, pondId, clock.today());
  if (!pond) throw new HttpError(404, "pond not found");

  // The session this summary is about: the one asked for, else the latest for this pond.
  const row = (
    diaryId
      ? db.prepare("SELECT * FROM diary WHERE visitor_id = ? AND id = ? AND pond_id = ? AND kind = 'session'").get(v, diaryId, pondId)
      : db.prepare("SELECT * FROM diary WHERE visitor_id = ? AND pond_id = ? AND kind = 'session' ORDER BY at DESC, id DESC LIMIT 1").get(v, pondId)
  ) as { at: string; payload: string } | undefined;
  if (diaryId && !row) throw new HttpError(404, "session not found for this pond");
  const s = row ? (JSON.parse(row.payload) as SessionPayloadStored) : null;

  const sections: TechnicianSummary["sections"] = [];
  sections.push({
    heading: "Pond",
    lines: [`${pond.nameEn} (${pond.nameTe}), crop day ${pond.cropDay}${pond.isSample ? " · SAMPLE DATA" : ""}`],
  });

  if (s) {
    const reported: string[] = [];
    for (const code of s.report?.symptoms ?? []) {
      const sym = SYMPTOMS.find((x) => x.code === code);
      if (sym) reported.push(`${sym.en} (${sym.te})`);
    }
    if (s.report?.text) reported.push(`Farmer's words: “${s.report.text}”`);
    if (s.since?.text) reported.push(`${sinceEnglish(s.since.text)} (farmer said: “${s.since.text}”)`);
    if (s.feed) reported.push(s.feed.kg !== null ? `Last feed: ${s.feed.kg} kg (farmer confirmed)` : `Last feed: ${s.feed.text}`);
    if (s.tested !== null) reported.push(`Had tested water before the call: ${s.tested ? "yes" : "no"}`);
    sections.push({ heading: `Reported by the farmer, ${when(row!.at)}`, lines: reported.length ? reported : ["Nothing reported."] });

    sections.push({
      heading: "Readings (told by the farmer, read from the meter)",
      lines: s.readings.length
        ? s.readings.map((r) => `${PARAM_EN[r.param]}: ${r.value}${unitShow(r.unit)} at ${when(r.takenAt)}${isLowDo(r) ? " (below 4 mg/L, MPEDA BMP)" : ""}`)
        : ["No reading taken."],
    });
  }

  // Recent recorded history: last three days of feed and DO before today.
  const feeds = db.prepare("SELECT date, qty_kg, is_sample FROM feed_logs WHERE visitor_id = ? AND pond_id = ? ORDER BY date DESC LIMIT 3").all(v, pondId) as { date: string; qty_kg: number; is_sample: number }[];
  const thisSession = new Set((s?.readings ?? []).map((r) => `${r.param}|${r.takenAt}|${r.value}`));
  const recentDo = readingsFor(db, v, pondId, 40)
    .filter((r) => r.param === "do" && !thisSession.has(`${r.param}|${r.takenAt}|${r.value}`))
    .slice(0, 3);
  const history = [
    ...feeds.map((f) => `Feed ${day(f.date)}: ${f.qty_kg} kg${f.is_sample ? " (sample)" : ""}`),
    ...recentDo.map((r) => `DO ${when(r.takenAt)}: ${r.value}${unitShow(r.unit)}${r.isSample ? " (sample)" : r.source === "farmer" ? " (told by the farmer, read from the meter)" : ""}`),
  ];
  const closed = db.prepare("SELECT * FROM concerns WHERE visitor_id = ? AND pond_id = ? AND status = 'closed' ORDER BY opened_at DESC LIMIT 2").all(v, pondId).map((r) => toConcern(r as Record<string, unknown>));
  history.push(...closed.map((c) => `Earlier concern ${when(c.openedAt)} (closed): ${c.summaryEn}`));
  sections.push({ heading: "Recent history", lines: history.length ? history : ["No records."] });

  const steps = techSteps(db, v, pondId);
  if (steps.length) {
    sections.push({
      heading: "Farmer's recollection of the technician's advice (not verified)",
      lines: steps.map((t) => `${when(t.at)}: “${t.text}”${t.kind === "medicine" ? " [medicine/dose: confirm again with technician]" : t.done ? " [done]" : " [to do]"}`),
    });
  }

  const open = openConcerns(db, v).filter((c) => c.pondId === pondId);
  sections.push({ heading: "Open concerns", lines: open.length ? open.map((c) => `${when(c.openedAt)}: ${c.summaryEn}`) : ["None."] });

  const title = `AquaRakshak summary · ${pond.nameEn} · ${when(clock.nowIso())}`;
  const footer = "Facts as reported by the farmer, and readings told by the farmer, read from the meter. No diagnosis. Guidance is demonstrative until reviewed by a qualified expert.";
  const text = [title, "", ...sections.flatMap((sec) => [`${sec.heading}:`, ...sec.lines.map((l) => `• ${l}`), ""]), footer].join("\n");
  const hasLowDo = !!s?.readings.some(isLowDo);
  return { pondId, title, sections, text, hasLowDo };
}
