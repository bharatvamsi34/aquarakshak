import { useCallback, useEffect, useState } from "react";
import type { AppConfig, Concern, PondOverview } from "../../shared/types.ts";
import { api } from "./api.ts";
import { ProviderBadges } from "./components/Badges.tsx";
import { SafetyNotice } from "./components/SafetyNotice.tsx";
import { Home } from "./screens/Home.tsx";

type Screen = { name: "home" } | { name: "diary"; pondId: string };

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [ponds, setPonds] = useState<PondOverview[]>([]);
  const [followups, setFollowups] = useState<Concern[]>([]);
  const [selectedPondId, setSelectedPondId] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [c, p, f] = await Promise.all([api.config(), api.ponds(), api.followups()]);
      setConfig(c);
      setPonds(p);
      setFollowups(f);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const demo = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <button type="button" className="brand" onClick={() => setScreen({ name: "home" })}>
          <span className="brand-te" lang="te">ఆక్వా రక్షక్</span>
          <span className="brand-en">AquaRakshak</span>
        </button>
        <ProviderBadges config={config} />
      </header>

      <div className="sample-banner" role="note">
        <span lang="te">నమూనా డేటా: ఈ చెరువులు, రికార్డులు ఉదాహరణ కోసం మాత్రమే.</span>
        <span className="en">Sample data: these ponds and records are illustrative, not a real farm.</span>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <span lang="te">సర్వర్‌తో కనెక్షన్ లేదు. మీ డేటా సురక్షితంగా ఉంది.</span>
          <span className="en">Cannot reach the server ({error}). Saved data is safe.</span>
        </div>
      )}

      {screen.name === "home" && (
        <Home
          config={config}
          ponds={ponds}
          followups={followups}
          selectedPondId={selectedPondId}
          onSelectPond={setSelectedPondId}
          onMic={() => undefined}
          onFollowUp={() => undefined}
          onOpenDiary={(pondId) => setScreen({ name: "diary", pondId })}
          onResetDemo={() => demo(api.resetDemo)}
          onNextDay={() => demo(api.nextDay)}
          busy={busy}
        />
      )}

      {screen.name === "diary" && (
        <main className="screen">
          <button type="button" className="link-btn" onClick={() => setScreen({ name: "home" })}>← Home</button>
        </main>
      )}

      <footer className="footer">
        <SafetyNotice />
      </footer>
    </div>
  );
}
