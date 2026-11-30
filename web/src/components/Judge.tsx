// Judge view (English) pieces: the header toggle, the "Safety rules active" strip and the step indicator.
import { MPEDA_RULE } from "../mpedaRule.ts";

/** Small switch in the header. */
export function JudgeToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={`judge-toggle ${on ? "on" : ""}`} onClick={() => onChange(!on)}>
      <span className="judge-knob" aria-hidden />
      <span>Judge view (English)</span>
    </button>
  );
}

/** One line by default; tap to see the rules. The verified rule is worded exactly as the warning card words it. */
export function SafetyStrip() {
  return (
    <details className="safety-strip">
      <summary>
        <span aria-hidden>🛡</span> <b>Safety rules active</b> <span className="strip-more">4 rules · tap to see</span>
      </summary>
      <ul>
        <li>Never names a disease.</li>
        <li>Never suggests a medicine or dose.</li>
        <li>Never saves an unconfirmed reading.</li>
        <li>
          One verified rule: {MPEDA_RULE.en}{" "}
          <a href={MPEDA_RULE.source.url} target="_blank" rel="noreferrer">{MPEDA_RULE.source.label}</a>
        </li>
      </ul>
    </details>
  );
}

export interface Stage {
  te: string;
  en: string;
}

/** The seven-step flow, numbered, with the current step highlighted. */
export function StepIndicator({ stages, current }: { stages: Stage[]; current: number }) {
  return (
    <div className="step-indicator" aria-label="Seven-step flow">
      <div className="step-now">
        Step {current + 1} of {stages.length}: <b>{stages[current]?.en}</b>
      </div>
      <ol>
        {stages.map((s, i) => (
          <li key={s.en} className={i < current ? "past" : i === current ? "now" : ""} aria-current={i === current ? "step" : undefined}>
            <span className="step-num">{i + 1}</span>
            <span className="en" lang="en">{s.en}</span>
            <span lang="te">{s.te}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
