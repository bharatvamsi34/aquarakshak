import type { Guidance } from "../../../shared/engine/guidance.ts";
import type { Line } from "../../../shared/speech/lines.ts";
import { MPEDA_SOURCE } from "../../../shared/safety.ts";
import { timeEn } from "../format.ts";

type Pair = Pick<Line, "te" | "en" | "tone">;

/** The three parts of the guidance, kept visibly separate: reported, measured, next. */
export function GuidancePanel({ g, showReported = true }: { g: Pick<Guidance, "reported" | "measured" | "next" | "doLow"> & { measuredLines?: Pair[] }; showReported?: boolean }) {
  return (
    <section className="guidance" aria-label="Guidance">
      {g.doLow && (
        <div className="urgent-banner" role="alert">
          <strong lang="te">ఆక్సిజన్ తక్కువ: వెంటనే చర్య తీసుకోండి</strong>
          <span className="en">Low oxygen: act now</span>
        </div>
      )}
      {showReported && (
        <div className="g-card g-reported">
          <h3><span lang="te">మీరు చెప్పింది</span> <span className="en">Reported by the farmer</span></h3>
          {g.reported.length ? <PairList items={g.reported} /> : <p className="en">Nothing reported.</p>}
        </div>
      )}
      <div className="g-card g-measured">
        <h3><span lang="te">కొలతలు</span> <span className="en">Measured and confirmed</span></h3>
        {g.measured.length === 0 ? (
          <p><span lang="te">ఇంకా ఏ కొలతా లేదు.</span> <span className="en">Nothing measured yet.</span></p>
        ) : (
          <ul className="readings">
            {g.measured.map((r, i) => (
              <li key={i} className={`reading reading-${r.status}`}>
                <span className="r-main">
                  {r.param === "do" ? "DO" : r.param === "ph" ? "pH" : r.param} <b>{r.value}</b> {r.unit === "pH" ? "" : r.unit}
                  <small> · {timeEn(r.takenAt)}</small>
                </span>
                {r.status === "low" && (
                  <span className="r-status">
                    <span lang="te">4 కంటే తక్కువ: ప్రమాదం</span> <span className="en">Below 4 mg/L: urgent</span>
                  </span>
                )}
                {r.status === "ok" && (
                  <span className="r-status">
                    <span lang="te">4 కంటే తక్కువ కాదు</span> <span className="en">Not below 4 mg/L</span>
                  </span>
                )}
                {r.status === "no_reference" && (
                  <span className="r-status">
                    <span lang="te">సూచన విలువ సెట్ చేయలేదు</span> <span className="en">Reference not yet configured</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {g.measured.some((r) => r.param === "do") && (
          <p className="source">
            <a href={MPEDA_SOURCE.url} target="_blank" rel="noreferrer">{MPEDA_SOURCE.label}</a>
            <span className="en"> · DO 4–6 ppm recommended; aeration advised below 4 ppm at night and early morning. ppm = mg/L.</span>
          </p>
        )}
      </div>
      <div className={`g-card g-next ${g.doLow ? "urgent" : ""}`}>
        <h3><span lang="te">ఇప్పుడు చేయాల్సినవి</span> <span className="en">What to check or do next</span></h3>
        <ol>
          {g.next.map((l, i) => (
            <li key={i} className={l.tone === "urgent" ? "urgent" : ""}>
              <span lang="te">{l.te}</span>
              <span className="en">{l.en}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function PairList({ items }: { items: Pair[] }) {
  return (
    <ul className="pairs">
      {items.map((l, i) => (
        <li key={i}>
          <span lang="te">{l.te}</span>
          <span className="en">{l.en}</span>
        </li>
      ))}
    </ul>
  );
}
