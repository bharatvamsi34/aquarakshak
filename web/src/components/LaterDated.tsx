// Records dated after the selected demo date (after the date was moved back): shown, never changed, clearly marked.
const istDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** True when the record's day (IST) is after the selected demo date. `day` may be an ISO time or a YYYY-MM-DD date. */
export function isLaterDated(day: string, today: string | null | undefined): boolean {
  if (!today) return false;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : istDay(day);
  return d > today;
}

/** `short` for narrow places (the pond card columns). */
export function LaterDated({ short = false }: { short?: boolean }) {
  return (
    <span className="later-dated" title="This record is dated after the selected demo date">
      <span lang="te">తర్వాతి తేదీ</span> <span className="en">{short ? "Later-dated" : "Later-dated: after the demo date"}</span>
    </span>
  );
}
