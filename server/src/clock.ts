// Demo clock: real time shifted by a whole number of days, so "Simulate next day" works.
// All dates are local calendar dates in IST, because the farmers are in Andhra Pradesh.

const IST_OFFSET_MIN = 330;
const DAY_MS = 86_400_000;

export function istDate(ms: number): string {
  return new Date(ms + IST_OFFSET_MIN * 60_000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date + "T00:00:00Z") + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / DAY_MS);
}

/** An ISO timestamp for a given IST date and time, e.g. ("2026-11-28", "06:30"). */
export function istTimestamp(date: string, hhmm: string): string {
  return new Date(Date.parse(`${date}T${hhmm}:00+05:30`)).toISOString();
}

export class Clock {
  offsetDays: number;
  realNow: () => number;
  constructor(offsetDays = 0, realNow: () => number = Date.now) {
    this.offsetDays = offsetDays;
    this.realNow = realNow;
  }
  nowMs(): number {
    return this.realNow() + this.offsetDays * DAY_MS;
  }
  nowIso(): string {
    return new Date(this.nowMs()).toISOString();
  }
  today(): string {
    return istDate(this.nowMs());
  }
}
