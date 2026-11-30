import type { AppConfig, Concern, PondOverview } from "../../../shared/types.ts";
import { PondCard } from "../components/PondCard.tsx";
import { Te } from "../components/Te.tsx";
import { dateEn, dateTe, dayIso } from "../format.ts";
import { TechChecklist } from "../components/TechChecklist.tsx";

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
  busy: boolean;
}

const istDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const weekdayEn = (date: string) => new Date(dayIso(date)).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** The demo date, always visible at the top. Moving it on is in Demo tools, at the bottom. */
function DemoDate({ today, offset }: { today: string; offset: number }) {
  return (
    <div className="demo-date" role="status" aria-label="Demo date">
      <span className="te-pair">
        <span className="te" lang="te">డెమో తేదీ: {dateTe(dayIso(today))}</span>
        <span className="en">
          Demo date: <strong>{weekdayEn(today)}</strong>
          {offset > 0 ? ` · ${offset} day${offset === 1 ? "" : "s"} ahead` : ""}
        </span>
      </span>
    </div>
  );
}

export function Home(p: HomeProps) {
  const pondName = (id: string) => p.ponds.find((x) => x.id === id);
  const today = p.config?.today ?? null;
  return (
    <main className="screen home">
      {today && <DemoDate today={today} offset={p.config?.dayOffset ?? 0} />}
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
              <PondCard pond={pond} selected={pond.id === p.selectedPondId} onSelect={() => p.onSelectPond(pond.id)} />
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
              const sameDay = today !== null && istDay(c.openedAt) === today;
              return (
                <li key={c.id}>
                  {sameDay && (
                    <div className="followup-hint">
                      <Te
                        te="ఇది ఈ రోజే చెప్పారు. రేపటి ఫాలో-అప్ చూడటానికి ముందు తర్వాతి రోజు నొక్కండి."
                        en="Reported today. To try the next-day check-in, tap Simulate next day first."
                      />
                      <button type="button" className="next-day-btn" onClick={p.onNextDay} disabled={p.busy}>
                        <span lang="te">తర్వాతి రోజు →</span> <span className="en">Simulate next day</span>
                      </button>
                    </div>
                  )}
                  <button type="button" className="followup-card" onClick={() => p.onFollowUp(c)}>
                    <Te te={pond?.nameTe ?? c.pondId} en={`${pond?.nameEn ?? c.pondId} · opened ${dateEn(c.openedAt)}`} />
                    <Te te={c.summaryTe} en={c.summaryEn} className="followup-text" />
                    <span className="followup-cta">
                      <span lang="te">ఇప్పుడు అడగండి</span> <span className="en">Check in now</span>
                    </span>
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
          te="తర్వాతి రోజు నొక్కితే డెమో తేదీ ఒక రోజు ముందుకు వెళ్తుంది, కాబట్టి మరుసటి రోజు ఫాలో-అప్ చూడవచ్చు."
          en="Simulate next day moves the demo date forward one day, so you can try the next-day follow-up."
          className="demo-tools-note"
        />
        <div className="row">
          <button type="button" className="next-day-btn" onClick={p.onNextDay} disabled={p.busy}>
            <span lang="te">తర్వాతి రోజు →</span> <span className="en">Simulate next day</span>
          </button>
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
