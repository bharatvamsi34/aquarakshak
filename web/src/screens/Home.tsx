import type { AppConfig, Concern, PondOverview } from "../../../shared/types.ts";
import { PondCard } from "../components/PondCard.tsx";
import { Te } from "../components/Te.tsx";
import { dateEn, dateTe, dayIso } from "../format.ts";
import { TechChecklist } from "../components/TechChecklist.tsx";
import { isLaterDated, LaterDated } from "../components/LaterDated.tsx";

export interface HomeProps {
  config: AppConfig | null;
  ponds: PondOverview[];
  followups: Concern[];
  selectedPondId: string | null;
  onSelectPond: (id: string) => void;
  onMic: () => void;
  onAfterCall: () => void;
  onChecklist: () => void;
  openTasks: number;
  onFollowUp: (c: Concern) => void;
  onOpenDiary: (pondId: string) => void;
  onResetDemo: () => void;
  onNextDay: () => void;
  onPrevDay: () => void;
  busy: boolean;
}

const istDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const weekdayEn = (date: string) => new Date(dayIso(date)).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/**
 * The demo date, always visible at the top, with a back and a forward arrow. Forward: one day ahead, any number
 * of times. Back: one day back, never earlier than the real today (disabled there). Per visitor, on the server.
 */
function DemoDate({ today, offset, busy, onPrev, onNext }: { today: string; offset: number; busy: boolean; onPrev: () => void; onNext: () => void }) {
  return (
    <div className="demo-date" aria-label="Demo date">
      <button type="button" className="date-arrow" onClick={onPrev} disabled={busy || offset <= 0} aria-label="Back one day (not before today)">
        ←
      </button>
      <span className="te-pair" role="status">
        <span className="te" lang="te">డెమో తేదీ: {dateTe(dayIso(today))}</span>
        <span className="en">
          Demo date: <strong>{weekdayEn(today)}</strong>
          {offset > 0 ? ` · ${offset} day${offset === 1 ? "" : "s"} ahead` : ""}
        </span>
      </span>
      <button type="button" className="date-arrow" onClick={onNext} disabled={busy} aria-label="Forward one day">
        →
      </button>
    </div>
  );
}

export function Home(p: HomeProps) {
  const pondName = (id: string) => p.ponds.find((x) => x.id === id);
  const today = p.config?.today ?? null;
  return (
    <main className="screen home">
      {today && <DemoDate today={today} offset={p.config?.dayOffset ?? 0} busy={p.busy} onPrev={p.onPrevDay} onNext={p.onNextDay} />}
      <section className="mic-zone">
        <button type="button" className="mic-big" onClick={p.onMic} aria-label="Tap and speak">
          <MicIcon />
        </button>
        <Te te="నొక్కి మాట్లాడండి" en="Tap and speak" className="mic-caption" />
        <Te
          te="ఉదా: “రెండో చెరువులో రొయ్యలు మేత తినడం లేదు”"
          en="e.g. “Prawns in Pond 2 are off-feed”"
          className="mic-hint"
        />
        <div className="row secondary-row">
          <button type="button" onClick={p.onAfterCall}>
            <span lang="te">📞 టెక్నీషియన్ ఏం చెప్పారు?</span>
            <span className="en">After the technician call</span>
          </button>
          {/* shown only once the chosen pond has a checklist */}
          {p.selectedPondId && p.openTasks > 0 && (
            <button type="button" onClick={p.onChecklist}>
              <span lang="te">✓ చెక్‌లిస్ట్ ({p.openTasks})</span>
              <span className="en">Tick tasks by voice</span>
            </button>
          )}
        </div>
      </section>

      <section>
        <Te as="h2" te="మీ చెరువులు" en="Your ponds" className="section-title" />
        <div className="pond-list">
          {p.ponds.map((pond) => (
            <div key={pond.id} className="pond-slot">
              <PondCard pond={pond} today={today} selected={pond.id === p.selectedPondId} onSelect={() => p.onSelectPond(pond.id)} />
              {pond.id === p.selectedPondId && <TechChecklist pondId={pond.id} />}
              <button type="button" className="diary-btn" onClick={() => p.onOpenDiary(pond.id)}>
                <span lang="te">📖 డైరీ చూడండి</span> <span className="en">Open diary</span>
              </button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <Te as="h2" te="తెరిచి ఉన్న సమస్యలు" en="Open follow-ups" className="section-title" />
        {p.followups.length === 0 ? (
          <Te te="ఏమీ లేవు" en="None right now" className="empty" />
        ) : (
          <ul className="followups">
            {p.followups.map((c) => {
              const pond = pondName(c.pondId);
              // due for the selected date: reported on an earlier day. Reported today: not due yet.
              // Reported after the selected date (the date was moved back): later-dated, no check-in offered.
              const sameDay = today !== null && istDay(c.openedAt) === today;
              const later = isLaterDated(c.openedAt, today);
              return (
                <li key={c.id}>
                  {sameDay && (
                    <div className="followup-hint">
                      <Te
                        te="ఇది ఈ రోజే చెప్పారు. రేపటి ఫాలో-అప్ చూడటానికి పైన డెమో తేదీలో → బాణం నొక్కండి."
                        en="Reported today. To try the next-day check-in, tap the → arrow on the demo date at the top."
                      />
                    </div>
                  )}
                  {later && <LaterDated />}
                  <button type="button" className={`followup-card ${later ? "later" : ""}`} onClick={() => p.onFollowUp(c)} disabled={later}>
                    <Te te={pond?.nameTe ?? c.pondId} en={`${pond?.nameEn ?? c.pondId} · opened ${dateEn(c.openedAt)}`} />
                    <Te te={c.summaryTe} en={c.summaryEn} className="followup-text" />
                    {later ? (
                      <span className="followup-cta">
                        <span lang="te">ఈ తేదీకి ఇంకా రాలేదు</span> <span className="en">Not due on this date</span>
                      </span>
                    ) : (
                      <span className="followup-cta">
                        <span lang="te">ఇప్పుడు అడగండి</span> <span className="en">Check in now</span>
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <details className="demo-tools">
        <summary>
          <span lang="te">డెమో సాధనాలు</span> <span className="en">Demo tools (for testing)</span>
        </summary>
        <Te
          te="డెమో తేదీని మార్చడానికి పైన ఉన్న ← → బాణాలు నొక్కండి. రీసెట్ నమూనా డేటాను, తేదీని మొదటికి తెస్తుంది."
          en="To change the demo date, use the ← → arrows at the top. Reset puts the sample data and the date back."
          className="demo-tools-note"
        />
        <div className="row">
          <button type="button" onClick={p.onResetDemo} disabled={p.busy}>
            <span lang="te">డెమో రీసెట్</span> <span className="en">Reset demo</span>
          </button>
        </div>
        {p.config?.recorder && (
          <a className="link-btn small" href="#/record">🎙 Record Telugu voice clips (one-time setup, not part of the demo)</a>
        )}
      </details>
    </main>
  );
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="56" height="56" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
