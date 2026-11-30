import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AppConfig, Concern, PondOverview } from "../../shared/types.ts";
import type { ChecklistItem, Ctx, Mode } from "../../shared/engine/conversation.ts";
import { api } from "./api.ts";
import { ProviderBadges } from "./components/Badges.tsx";
import { SafetyNotice } from "./components/SafetyNotice.tsx";
import { Home } from "./screens/Home.tsx";
import { Conversation } from "./screens/Conversation.tsx";
import { Recorder } from "./screens/Recorder.tsx";
import { AfterCallIntro } from "./screens/AfterCallIntro.tsx";
import { BottomNav, DiaryPicker, navTab } from "./components/BottomNav.tsx";
import { JudgeToggle, SafetyStrip } from "./components/Judge.tsx";
import { JudgeContext, useJudgeToggle } from "./judge.ts";
import { Diary } from "./screens/Diary.tsx";
import { Summary } from "./screens/Summary.tsx";
import { BrowserRecognizer } from "./speech/browserRecognizer.ts";
import { LocalSpeaker, loadManifest, voicesReady } from "./speech/speaker.ts";
import type { Recognizer, Speaker } from "./speech/types.ts";
import { SarvamRecognizer, SarvamSpeaker } from "./speech/sarvam.ts";
import { FallbackRecognizer } from "./speech/fallback.ts";

type Screen =
  | { name: "home" }
  | { name: "conversation"; key: number; mode: Mode; pondId: string | null; concern?: Concern; checklist?: ChecklistItem[]; listenFirst: boolean }
  | { name: "diary"; pondId: string }
  | { name: "diaryPick" }
  | { name: "afterIntro"; pondId: string | null }
  | { name: "summary"; pondId: string; diaryId: number | null; back?: "diary" | "home" }
  | { name: "record" };

const fromHash = (): Screen => (window.location.hash === "#/record" ? { name: "record" } : { name: "home" });

const DAY_MS = 86_400_000;


export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [ponds, setPonds] = useState<PondOverview[]>([]);
  // The same ponds with their latest records as of the demo date. The conversation reads back only these, so a
  // record dated after the selected date (the date was moved back) is never read back as the latest.
  const [pondsAsOf, setPondsAsOf] = useState<PondOverview[]>([]);
  const [followups, setFollowups] = useState<Concern[]>([]);
  const [selectedPondId, setSelectedPondId] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>(fromHash);
  useEffect(() => {
    const onHash = () => setScreen(fromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const goHome = () => {
    if (window.location.hash) history.replaceState(null, "", window.location.pathname);
    setScreen({ name: "home" });
  };
  const [error, setError] = useState<string | null>(null);
  // Judge view (English): display only, remembered per visitor. Never touches the voice or demo mode.
  const [judge, setJudge] = useJudgeToggle();
  const [busy, setBusy] = useState(false);
  const [speaker, setSpeaker] = useState<Speaker | null>(null);

  // Speech provider: Sarvam through our server when the server has a key, otherwise the browser.
  // If Sarvam fails (credits run out, rate limit, service down), listening switches to browser speech and
  // speaking to the recorded clips / device voice. Sarvam is tried again after a short wait; the badge
  // says "Sarvam unavailable" until it works again.
  const [sttDown, setSttDown] = useState(false);
  const [ttsDown, setTtsDown] = useState(false);
  const sarvamDown = sttDown || ttsDown;
  const browserRecognizer = useMemo(() => new BrowserRecognizer(), []);
  const sarvamWithFallback = useMemo(
    () => new FallbackRecognizer(new SarvamRecognizer(), browserRecognizer, () => setSttDown(true), { onRecover: () => setSttDown(false) }),
    [browserRecognizer],
  );
  const useSarvam = config?.speechProvider === "sarvam";
  const recognizer: Recognizer = useSarvam ? sarvamWithFallback : browserRecognizer;
  const [localSpeaker, setLocalSpeaker] = useState<LocalSpeaker | null>(null);
  useEffect(() => {
    // Wait for the device's voices first: a phone with a Telugu voice speaks with it and never downloads
    // the clips; a laptop without one preloads every clip now, so speech has no gaps.
    void Promise.all([loadManifest(), voicesReady()]).then(([m]) => {
      const local = new LocalSpeaker(m);
      void local.preload();
      setLocalSpeaker(local);
    });
  }, []);
  const configLoaded = config !== null;
  useEffect(() => {
    if (!localSpeaker || !configLoaded) return;
    setSpeaker(useSarvam ? new SarvamSpeaker(localSpeaker, () => setTtsDown(true), { onRecover: () => setTtsDown(false) }) : localSpeaker);
  }, [localSpeaker, configLoaded, useSarvam]);

  const refresh = useCallback(async () => {
    try {
      const [c, p, pa, f] = await Promise.all([api.config(), api.ponds(), api.pondsAsOf(), api.followups()]);
      setConfig(c);
      setPonds(p);
      setPondsAsOf(pa); // loaded together with ponds, so the two lists always match
      setFollowups(f);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // The engine reads the latest ponds and demo clock through a ref, never a stale copy.
  const live = useRef({ ponds, pondsAsOf, config });
  live.current = { ponds, pondsAsOf, config };
  const ctx = useCallback((): Ctx => {
    const offset = live.current.config?.dayOffset ?? 0;
    const now = new Date(Date.now() + offset * DAY_MS);
    return {
      ponds: live.current.pondsAsOf,
      now: now.toISOString(),
      today: live.current.config?.today ?? now.toISOString().slice(0, 10),
    };
  }, []);

  const demo = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const openConversation = (mode: Mode, opts: { pondId: string | null; concern?: Concern; checklist?: ChecklistItem[]; listenFirst: boolean }) =>
    setScreen({ name: "conversation", key: Date.now(), mode, ...opts });

  // Open checklist tasks for the selected pond (ordinary actions only; medicine items are never tasks).
  const [openTasks, setOpenTasks] = useState<ChecklistItem[]>([]);
  useEffect(() => {
    if (!selectedPondId || screen.name !== "home") return;
    api.techSteps(selectedPondId).then(
      (steps) => setOpenTasks(steps.filter((s) => s.kind === "action" && !s.done).map((s) => ({ id: s.id, text: s.text }))),
      () => setOpenTasks([]),
    );
  }, [selectedPondId, screen.name]);

  return (
    <JudgeContext.Provider value={judge}>
    <div className={`app-root ${judge ? "judge" : ""}`}>
      <header className="topbar">
        <button type="button" className="brand" onClick={goHome}>
          <span className="brand-te" lang="te">ఆక్వా రక్షక్</span>
          <span className="brand-en">AquaRakshak</span>
        </button>
        <div className="topbar-right">
          <JudgeToggle on={judge} onChange={setJudge} />
          <ProviderBadges config={config} sarvamDown={sarvamDown} />
        </div>
      </header>
      {judge && <SafetyStrip />}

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
          onMic={() => openConversation("emergency", { pondId: selectedPondId, listenFirst: true })}
          onAfterCall={() => setScreen({ name: "afterIntro", pondId: selectedPondId })}
          onChecklist={() => openConversation("checklist", { pondId: selectedPondId, checklist: openTasks, listenFirst: false })}
          openTasks={openTasks.length}
          onFollowUp={(c) => openConversation("followup", { pondId: c.pondId, concern: c, listenFirst: false })}
          onOpenDiary={(pondId) => setScreen({ name: "diary", pondId })}
          onResetDemo={() => demo(api.resetDemo)}
          onNextDay={() => demo(api.nextDay)}
          onPrevDay={() => demo(api.prevDay)}
          busy={busy}
        />
      )}

      {screen.name === "conversation" && speaker && ponds.length > 0 && (
        <Conversation
          key={screen.key}
          ponds={ponds}
          ctx={ctx}
          recognizer={recognizer}
          speaker={speaker}
          mode={screen.mode}
          pondId={screen.pondId}
          concern={screen.concern}
          checklist={screen.checklist}
          listenFirst={screen.listenFirst}
          onSaved={() => void refresh()}
          onHome={goHome}
          onSummary={(pondId, diaryId) => setScreen({ name: "summary", pondId, diaryId })}
        />
      )}

      {screen.name === "diary" && (
        <Diary
          key={screen.pondId}
          pondId={screen.pondId}
          today={config?.today ?? null}
          onBack={goHome}
          onSummary={(diaryId) => setScreen({ name: "summary", pondId: screen.pondId, diaryId, back: "diary" })}
        />
      )}

      {screen.name === "summary" && (
        <Summary
          pondId={screen.pondId}
          diaryId={screen.diaryId}
          onBack={() => (screen.back === "diary" ? setScreen({ name: "diary", pondId: screen.pondId }) : goHome())}
        />
      )}

      {screen.name === "record" && <Recorder onHome={goHome} />}

      {/* After the call: the intro first; nothing speaks or listens until Start is tapped */}
      {screen.name === "afterIntro" && (
        <AfterCallIntro onStart={() => openConversation("aftercall", { pondId: screen.pondId, listenFirst: false })} />
      )}

      {screen.name === "diaryPick" && (
        <DiaryPicker
          ponds={ponds}
          onPick={(pondId) => {
            setSelectedPondId(pondId);
            setScreen({ name: "diary", pondId });
          }}
        />
      )}

      <BottomNav
        active={navTab(screen)}
        onHome={goHome}
        onDiary={() => setScreen(selectedPondId ? { name: "diary", pondId: selectedPondId } : { name: "diaryPick" })}
        onAfterCall={() => setScreen({ name: "afterIntro", pondId: selectedPondId })}
      />

      <footer className="footer">
        <SafetyNotice />
      </footer>
    </div>
    </JudgeContext.Provider>
  );
}
