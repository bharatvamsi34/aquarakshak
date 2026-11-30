import { useEffect, useRef } from "react";
import type { PondOverview } from "../../../shared/types.ts";

export type NavTab = "home" | "diary" | "aftercall";

/** Which bottom tab a screen belongs to. */
export function navTab(s: { name: string; mode?: string }): NavTab | null {
  if (s.name === "home") return "home";
  if (s.name === "diary" || s.name === "diaryPick" || s.name === "summary") return "diary";
  if (s.name === "afterIntro" || (s.name === "conversation" && s.mode === "aftercall")) return "aftercall";
  return null;
}

/** Bottom navigation: large targets, Telugu with English, the current screen marked. */
export function BottomNav({ active, onHome, onDiary, onAfterCall }: { active: NavTab | null; onHome: () => void; onDiary: () => void; onAfterCall: () => void }) {
  const tab = (id: NavTab, icon: string, te: string, en: string, go: () => void) => (
    <button type="button" className={`nav-tab ${active === id ? "active" : ""}`} aria-current={active === id ? "page" : undefined} onClick={go}>
      <span className="nav-icon" aria-hidden>{icon}</span>
      <span lang="te">{te}</span>
      <span className="en">{en}</span>
    </button>
  );
  // The bar's real height (its labels can wrap, and it includes the phone's bottom safe area) goes into --nav-h,
  // so the page reserves exactly that space and nothing is ever hidden under the bar.
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const set = () => document.documentElement.style.setProperty("--nav-h", `${Math.ceil(el.getBoundingClientRect().height)}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <nav className="bottom-nav" aria-label="Main" ref={ref}>
      {tab("home", "🏠", "హోమ్", "Home", onHome)}
      {tab("diary", "📖", "డైరీ", "Diary", onDiary)}
      {tab("aftercall", "📞", "కాల్ తర్వాత", "After the call", onAfterCall)}
    </nav>
  );
}

/** Diary tab with no pond chosen yet: pick one. */
export function DiaryPicker({ ponds, onPick }: { ponds: PondOverview[]; onPick: (pondId: string) => void }) {
  return (
    <main className="screen diary-picker">
      <h2 className="te-pair">
        <span className="te" lang="te">ఏ చెరువు డైరీ?</span>
        <span className="en">Which pond's diary?</span>
      </h2>
      {ponds.map((p) => (
        <button key={p.id} type="button" className="diary-btn" onClick={() => onPick(p.id)}>
          <span lang="te">📖 {p.nameTe}</span> <span className="en">{p.nameEn}</span>
        </button>
      ))}
    </main>
  );
}
