// Anonymous demo visitors. Each browser makes a random 128-bit id, keeps it in local storage and sends it
// as the X-Visitor-Id header. It is a demo session marker, not a login: it names no one and proves nothing.
// Each visitor gets its own sample farm, demo clock and Reset. Idle visitors are deleted after 7 days.

import { type Db, inTransaction } from "./db.ts";
import { HttpError } from "./errors.ts";
import { Clock, istDate } from "./clock.ts";
import { seedRows } from "./seed.ts";

export const VISITOR_HEADER = "x-visitor-id";
/** 128 bits as 32 lowercase hex characters. */
export const VISITOR_ID_RE = /^[0-9a-f]{32}$/;
/** At most this many demo farms; past it, the longest-idle farm is deleted first. */
export const MAX_VISITORS = 2000;
/** Visitors not seen for this long are deleted, with all their data. Counted from the last visit. */
export const IDLE_MS = 7 * 86_400_000;
/** last_seen is written at most this often per visitor. */
const TOUCH_MS = 60_000;

export interface Visitor {
  id: string;
  clock: Clock;
}

export function parseVisitorId(raw: unknown): string {
  if (typeof raw !== "string" || !VISITOR_ID_RE.test(raw)) throw new HttpError(400, "visitor id missing or malformed");
  return raw;
}

/**
 * The visitor for a request. The first time an id is seen, its sample farm is created in the same
 * transaction, so a page's first requests arriving together can never seed it twice.
 */
export function ensureVisitor(db: Db, id: string, realNow: () => number, maxVisitors = MAX_VISITORS): Visitor {
  const now = realNow();
  const row = db.prepare("SELECT day_offset, last_seen FROM visitors WHERE id = ?").get(id) as { day_offset: number; last_seen: number } | undefined;
  if (row) {
    if (now - Number(row.last_seen) > TOUCH_MS) db.prepare("UPDATE visitors SET last_seen = ? WHERE id = ?").run(now, id);
    return { id, clock: new Clock(Number(row.day_offset), realNow) };
  }
  inTransaction(db, () => {
    const { n } = db.prepare("SELECT COUNT(*) AS n FROM visitors").get() as { n: number };
    const over = Number(n) - maxVisitors + 1;
    if (over > 0) {
      db.prepare("DELETE FROM visitors WHERE id IN (SELECT id FROM visitors ORDER BY last_seen, created_at LIMIT ?)").run(over);
    }
    db.prepare("INSERT INTO visitors (id, created_at, last_seen, day_offset) VALUES (?, ?, ?, 0)").run(id, now, now);
    seedRows(db, id, istDate(now));
  });
  return { id, clock: new Clock(0, realNow) };
}

/** Reset demo: this visitor's farm back to the sample data, and its clock back to today. */
export function resetVisitor(db: Db, v: Visitor): void {
  inTransaction(db, () => {
    db.prepare("UPDATE visitors SET day_offset = 0 WHERE id = ?").run(v.id);
    v.clock.offsetDays = 0;
    db.prepare("DELETE FROM ponds WHERE visitor_id = ?").run(v.id);
    seedRows(db, v.id, v.clock.today());
  });
}

/** Simulate next day: only this visitor's clock moves. */
export function nextDay(db: Db, v: Visitor): void {
  v.clock.offsetDays += 1;
  db.prepare("UPDATE visitors SET day_offset = ? WHERE id = ?").run(v.clock.offsetDays, v.id);
}

/**
 * Back one day: only this visitor's clock moves, and never earlier than the real today.
 * Returns false (and changes nothing) when the demo date is already the real today.
 * Saved records and their times are never touched; the clock is the only thing that moves.
 */
export function prevDay(db: Db, v: Visitor): boolean {
  if (v.clock.offsetDays <= 0) return false;
  v.clock.offsetDays -= 1;
  db.prepare("UPDATE visitors SET day_offset = ? WHERE id = ?").run(v.clock.offsetDays, v.id);
  return true;
}

/** Delete visitors idle for 7 days, with all their data. Returns how many were deleted. */
export function purgeIdleVisitors(db: Db, now: number): number {
  return Number(db.prepare("DELETE FROM visitors WHERE last_seen < ?").run(now - IDLE_MS).changes);
}
