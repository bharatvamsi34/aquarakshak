import type { PondOverview } from "../../../shared/types.ts";
import { dateEn, dateTe, dayIso } from "../format.ts";
import { SampleBadge } from "./Badges.tsx";
import { isLaterDated, LaterDated } from "./LaterDated.tsx";

export function PondCard({ pond, today = null, selected, onSelect }: { pond: PondOverview; today?: string | null; selected: boolean; onSelect: () => void }) {
  return (
    <button type="button" className={`pond-card ${selected ? "selected" : ""}`} onClick={onSelect} aria-pressed={selected}>
      <div className="pond-head">
        <span className="pond-num" aria-hidden>{pond.number}</span>
        <span className="te-pair">
          <span className="te" lang="te">{pond.nameTe}</span>
          <span className="en">{pond.nameEn}</span>
        </span>
        {pond.isSample && <SampleBadge />}
      </div>
      <dl className="pond-facts">
        <div>
          <dt><span lang="te">పంట రోజు</span> <span className="en">Crop day</span></dt>
          <dd>{pond.cropDay}</dd>
        </div>
        <div>
          <dt><span lang="te">చివరి DO</span> <span className="en">Last DO</span></dt>
          <dd>
            {pond.lastDo ? (
              <>
                {pond.lastDo.value} <small>{pond.lastDo.unit}</small>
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
      {pond.openConcerns > 0 && (
        <div className="pond-alert">
          <span lang="te">{pond.openConcerns} సమస్య తెరిచి ఉంది</span> <span className="en">{pond.openConcerns} open concern</span>
        </div>
      )}
    </button>
  );
}
