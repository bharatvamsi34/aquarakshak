import type { PondOverview } from "../../../shared/types.ts";
import { doStatus } from "../../../shared/safety.ts";
import { dateEn, dateTe, dayIso } from "../format.ts";
import { isLaterDated, LaterDated } from "./LaterDated.tsx";

/** DO colour state, from the MPEDA rule in shared/safety.ts (below 4 ppm: aeration advised). Words as well as colour. */
const DO_STATE = {
  low: { te: "4 ppm కంటే తక్కువ", en: "Below 4 ppm" },
  ok: { te: "4 ppm లేదా ఎక్కువ", en: "4 ppm or more" },
} as const;

/** One pond on the Ponds tab. The whole card is one button: it opens that pond's diary. */
export function PondCard({ pond, today = null, onOpen }: { pond: PondOverview; today?: string | null; onOpen: () => void }) {
  const d = pond.lastDo;
  const state = d && (d.unit === "mg/L" || d.unit === "ppm") ? doStatus(d.value, d.unit) : null;
  return (
    <button type="button" className="pond-card" onClick={onOpen} aria-label={`${pond.nameEn}: open diary`}>
      <div className="pond-head">
        <span className="pond-num" aria-hidden>{pond.number}</span>
        <span className="te-pair">
          <span className="te" lang="te">{pond.nameTe}</span>
          <span className="en">{pond.nameEn}</span>
        </span>
        {pond.openConcerns > 0 && (
          <span className="concern-chip">
            <span lang="te">{pond.openConcerns} సమస్య</span> <span className="en">{pond.openConcerns} open concern{pond.openConcerns === 1 ? "" : "s"}</span>
          </span>
        )}
      </div>
      <dl className="pond-facts">
        <div>
          <dt><span lang="te">పంట రోజు</span> <span className="en">Crop day</span></dt>
          <dd>{pond.cropDay}</dd>
        </div>
        <div className={state ? `do-${state}` : ""}>
          <dt><span lang="te">చివరి DO</span> <span className="en">Last oxygen (DO)</span></dt>
          <dd>
            {pond.lastDo && state ? (
              <>
                <span className="do-value">{pond.lastDo.value} <small>{pond.lastDo.unit}</small></span>
                <span className={`do-state ${state}`}>
                  <span lang="te">{DO_STATE[state].te}</span> <span className="en">{DO_STATE[state].en}</span>
                </span>
                <span className="when">{dateTe(pond.lastDo.takenAt)} · {dateEn(pond.lastDo.takenAt)}</span>
                {isLaterDated(pond.lastDo.takenAt, today) && <LaterDated short />}
              </>
            ) : (
              <span className="muted">—</span>
            )}
          </dd>
        </div>
        <div>
          <dt><span lang="te">చివరి మేత</span> <span className="en">Last feed</span></dt>
          <dd>
            {pond.lastFeed ? (
              <>
                {pond.lastFeed.qtyKg} <small>kg</small>
                <span className="when">{dateTe(dayIso(pond.lastFeed.date))} · {dateEn(dayIso(pond.lastFeed.date))}</span>
                {isLaterDated(pond.lastFeed.date, today) && <LaterDated short />}
              </>
            ) : (
              <span className="muted">—</span>
            )}
          </dd>
        </div>
      </dl>
      <span className="pond-open">
        <span lang="te">డైరీ చూడండి</span> <span className="en">Open diary</span>
        <span className="chevron" aria-hidden>›</span>
      </span>
    </button>
  );
}
