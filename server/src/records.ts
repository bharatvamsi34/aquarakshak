// Writes for a confirmed conversation. One transaction per save, scoped to one pond.

import type { Db } from "./db.ts";
import { inTransaction } from "./db.ts";
import type { Clock } from "./clock.ts";
import { HttpError } from "./errors.ts";
import { getConcern, getPond } from "./repo.ts";
import { buildGuidance, type ConfirmedReading, type Guidance } from "../../shared/engine/guidance.ts";
import type { FollowupPayload, SessionPayload } from "../../shared/engine/conversation.ts";
import { SYMPTOMS } from "../../shared/nlu/lexicon.ts";
import type { Line } from "../../shared/speech/lines.ts";

const pair = (l: Line) => ({ te: l.te, en: l.en, tone: l.tone ?? null });

/** Guidance as stored: plain text pairs, recomputed on the server from the confirmed facts. */
export function storedGuidance(g: Guidance) {
  return {
    reported: g.reported.map(pair),
    measured: g.measured,
    measuredLines: g.measuredLines.map(pair),
    next: g.next.map(pair),
    doLow: g.doLow,
    source: g.source,
  };
}

function insertReadings(db: Db, pondId: string, readings: ConfirmedReading[]) {
  const ins = db.prepare("INSERT INTO readings (pond_id, taken_at, param, value, unit, source, is_sample) VALUES (?, ?, ?, ?, ?, 'farmer', 0)");
  for (const r of readings) ins.run(pondId, r.takenAt, r.param, r.value, r.unit);
}

export function saveSession(db: Db, clock: Clock, p: SessionPayload) {
  if (!getPond(db, p.pondId, clock.today())) throw new HttpError(404, "pond not found");
  const guidance = buildGuidance({
    reportText: p.report?.text ?? null,
    symptoms: p.report?.symptoms ?? [],
    sinceText: p.since?.text ?? null,
    feedKg: p.feed?.kg ?? null,
    feedText: p.feed?.text ?? null,
    readings: p.readings,
  });
  const symptoms = (p.report?.symptoms ?? []).map((c) => SYMPTOMS.find((s) => s.code === c)!);
  const summaryTe = symptoms.length ? symptoms.map((s) => s.te).join(", ") : p.report?.text || "వివరాలు నమోదు చేశారు";
  const summaryEn = symptoms.length ? symptoms.map((s) => s.en).join(", ") : p.report?.text ? "Farmer's own words (see Telugu)" : "Details recorded";
  const at = clock.nowIso();

  return inTransaction(db, () => {
    insertReadings(db, p.pondId, p.readings);
    const c = db
      .prepare("INSERT INTO concerns (pond_id, opened_at, status, symptoms, summary_en, summary_te, is_sample) VALUES (?, ?, 'open', ?, ?, ?, 0)")
      .run(p.pondId, at, JSON.stringify(p.report?.symptoms ?? []), summaryEn, summaryTe);
    const concernId = Number(c.lastInsertRowid);
    const payload = { report: p.report, since: p.since, feed: p.feed, tested: p.tested, readings: p.readings, guidance: storedGuidance(guidance) };
    const d = db
      .prepare("INSERT INTO diary (pond_id, at, kind, concern_id, payload, is_sample) VALUES (?, ?, 'session', ?, ?, 0)")
      .run(p.pondId, at, concernId, JSON.stringify(payload));
    return { id: Number(d.lastInsertRowid), concernId, doLow: guidance.doLow };
  });
}

export function saveFollowup(db: Db, clock: Clock, p: FollowupPayload) {
  const concern = getConcern(db, p.concernId);
  if (!concern) throw new HttpError(404, "concern not found");
  if (concern.pondId !== p.pondId) throw new HttpError(400, "concern belongs to another pond");
  if (concern.status !== "open") throw new HttpError(409, "concern is already closed");
  const guidance = buildGuidance({ reportText: null, symptoms: [], sinceText: null, feedKg: null, feedText: null, readings: p.readings });
  const close = p.feedingImproved === true && !guidance.doLow;
  const at = clock.nowIso();

  return inTransaction(db, () => {
    insertReadings(db, p.pondId, p.readings);
    const payload = { feedingImproved: p.feedingImproved, readings: p.readings, guidance: storedGuidance(guidance), closed: close };
    const d = db
      .prepare("INSERT INTO diary (pond_id, at, kind, concern_id, payload, is_sample) VALUES (?, ?, 'followup', ?, ?, 0)")
      .run(p.pondId, at, p.concernId, JSON.stringify(payload));
    if (close) db.prepare("UPDATE concerns SET status = 'closed', closed_at = ? WHERE id = ?").run(at, p.concernId);
    return { id: Number(d.lastInsertRowid), closed: close, doLow: guidance.doLow };
  });
}
