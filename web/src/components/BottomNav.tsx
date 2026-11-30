import { useEffect, useRef } from "react";
import type { NavTab } from "../nav.ts";

/** Bottom navigation: large targets, Telugu with English, the current screen marked. */
export function BottomNav({ active, onTab }: { active: NavTab | null; onTab: (t: NavTab) => void }) {
  const tab = (id: NavTab, icon: string, te: string, en: string) => (
    <button type="button" className={`nav-tab ${active === id ? "active" : ""}`} aria-current={active === id ? "page" : undefined} onClick={() => onTab(id)}>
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
      {tab("home", "🏠", "హోమ్", "Home")}
      {tab("ponds", "🦐", "చెరువులు", "Ponds")}
      {tab("aftercall", "📞", "కాల్ తర్వాత", "After the call")}
    </nav>
  );
}
