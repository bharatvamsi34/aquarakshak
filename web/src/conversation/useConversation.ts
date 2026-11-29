import { useCallback, useEffect, useRef, useState } from "react";
import { start, step, type ChecklistItem, type Ctx, type Effect, type Input, type Mode, type Reply, type Session } from "../../../shared/engine/conversation.ts";
import { cannotListen, type Line } from "../../../shared/speech/lines.ts";
import type { Concern } from "../../../shared/types.ts";
import { api } from "../api.ts";
import type { ListenFailure, Recognizer, Speaker } from "../speech/types.ts";
import { glossFarmer } from "../../../shared/nlu/gloss.ts";
import { ScreenAwake } from "../wakeLock.ts";

export type Source = "mic" | "demo" | "typed" | "edited" | "button";

type NewTurn = { who: "app"; lines: Line[] } | { who: "farmer"; text: string; source: Source; before: Session; gloss: string };
export type Turn = NewTurn & { id: number };

export type Status = "idle" | "listening" | "speaking" | "saving";

export interface ConversationOptions {
  ctx: () => Ctx;
  recognizer: Recognizer;
  speaker: Speaker;
  mode: Mode;
  pondId: string | null;
  concern?: Concern;
  checklist?: ChecklistItem[];
  /** Opened by tapping the mic on Home: listen at once instead of speaking the first question. */
  listenFirst: boolean;
  onSaved: () => void;
}

const HARD_FAILURES: ListenFailure[] = ["not_allowed", "offline", "network", "unavailable", "error"];

export function useConversation(o: ConversationOptions) {
  const [reply, setReply] = useState<Reply | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [interim, setInterim] = useState("");
  const [failure, setFailure] = useState<ListenFailure | null>(o.recognizer.available() ? null : "unavailable");
  const [demo, setDemo] = useState(!o.recognizer.available());

  const session = useRef<Session | null>(null);
  const nextId = useRef(1);
  const alive = useRef(true);
  const demoRef = useRef(demo);
  demoRef.current = demo;
  const opts = useRef(o);
  opts.current = o;

  const push = (t: NewTurn) => setTurns((ts) => [...ts, { ...t, id: nextId.current++ }]);

  const listen = useCallback(async () => {
    if (!alive.current) return;
    opts.current.speaker.stop();
    setStatus("listening");
    setInterim("");
    const res = await opts.current.recognizer.listen(setInterim);
    if (!alive.current) return;
    setInterim("");
    setStatus("idle");
    if (res.ok) {
      setFailure(null);
      await apply({ type: "heard", text: res.text }, { text: res.text, source: "mic" });
      return;
    }
    if (res.reason === "busy" || res.reason === "aborted") return;
    if (HARD_FAILURES.includes(res.reason)) {
      // Service failure: say so clearly, keep everything, offer the labelled demo mode.
      setFailure(res.reason);
      setDemo(true);
      if (res.reason === "unavailable") await tellCannotListen();
      return;
    }
    await apply({ type: "nothing_heard" }, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const perform = useCallback(async (effect: Effect) => {
    setStatus("saving");
    try {
      let res: { id: number };
      switch (effect.type) {
        case "save_session":
          res = await api.post(`/api/ponds/${effect.payload.pondId}/sessions`, effect.payload);
          break;
        case "save_followup":
          res = await api.post(`/api/concerns/${effect.payload.concernId}/followups`, effect.payload);
          break;
        case "save_tech_step":
          res = await api.post(`/api/ponds/${effect.payload.pondId}/tech-steps`, { text: effect.payload.text });
          break;
        case "tick_step":
          res = await api.tick(effect.payload.id, effect.payload.done);
          break;
      }
      opts.current.onSaved();
      return { type: "save_result", ok: true, id: res.id } as const;
    } catch {
      return { type: "save_result", ok: false } as const;
    } finally {
      setStatus("idle");
    }
  }, []);

  /** Feed one input to the state machine, show and speak the reply, then act on it. */
  const apply = useCallback(
    async (input: Input, farmer: { text: string; source: Source; gloss?: string } | null, base?: Session): Promise<void> => {
      const s = base ?? session.current;
      if (!s) return;
      if (farmer) {
        const gloss = farmer.gloss ?? glossFarmer(farmer.text, opts.current.ctx().ponds, s.step);
        push({ who: "farmer", text: farmer.text, source: farmer.source, before: s, gloss });
      }
      const r = step(s, input, opts.current.ctx());
      session.current = r.session;
      setReply(r);
      if (r.say.length) push({ who: "app", lines: r.say });
      if (r.effect) {
        if (r.say.length) await speak(r.say);
        const result = await perform(r.effect);
        return apply(result, null);
      }
      await speak(r.say);
      const auto = r.listen && !demoRef.current && r.session.failures < 2 && r.buttons.length === 0;
      if (auto && alive.current) void listen();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  /** The browser cannot listen: say so in the conversation itself (Telugu and English), once. */
  const toldCannotListen = useRef(false);
  const tellCannotListen = async () => {
    if (toldCannotListen.current) return;
    toldCannotListen.current = true;
    const l = cannotListen();
    push({ who: "app", lines: [l] });
    await speak([l]);
  };

  const speak = async (lines: Line[]) => {
    if (!lines.length || !alive.current) return;
    setStatus("speaking");
    await opts.current.speaker.speak(lines);
    if (alive.current) setStatus((st) => (st === "speaking" ? "idle" : st));
  };

  // Keep the screen on while listening, speaking or saving; let it sleep when idle.
  const awake = useRef<ScreenAwake | null>(null);
  useEffect(() => {
    awake.current = new ScreenAwake();
    return () => awake.current?.dispose();
  }, []);
  useEffect(() => {
    awake.current?.set(status !== "idle");
  }, [status]);

  // Start once
  useEffect(() => {
    alive.current = true;
    const first = start(opts.current.ctx(), { mode: o.mode, pondId: o.pondId, concern: o.concern, checklist: o.checklist });
    session.current = first.session;
    setReply(first);
    push({ who: "app", lines: first.say });
    void (async () => {
      if (o.listenFirst && !demoRef.current) return void listen();
      await speak(first.say);
      if (!opts.current.recognizer.available()) await tellCannotListen();
      if (first.listen && !demoRef.current) void listen();
    })();
    return () => {
      alive.current = false;
      opts.current.recognizer.abort();
      opts.current.speaker.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Offline is announced at once, not only on the next tap (M0 card H3).
  useEffect(() => {
    const off = () => {
      opts.current.recognizer.abort();
      setFailure("offline");
      setDemo(true);
    };
    const on = () => setFailure((f) => (f === "offline" ? null : f));
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    if (!navigator.onLine) off();
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
    };
  }, []);

  // Rapid taps wedged Chrome's recogniser in M0 (card H5): ignore taps while it starts or stops,
  // and any second tap within half a second.
  const lastTap = useRef(0);
  const micTap = () => {
    const now = performance.now();
    if (now - lastTap.current < 500 || opts.current.recognizer.busy?.()) return;
    lastTap.current = now;
    if (status === "listening") return opts.current.recognizer.stop();
    if (status === "saving") return;
    setDemo(false);
    setFailure(null);
    void listen();
  };

  const tap = (value: string, te: string, en: string) => {
    if (status === "listening") opts.current.recognizer.abort();
    void apply({ type: "tap", value }, { text: te, source: "button", gloss: en });
  };

  const demoSay = (text: string, en?: string) => void apply({ type: "heard", text }, { text, source: "demo", gloss: en });
  const typed = (text: string) => text.trim() && void apply({ type: "heard", text: text.trim() }, { text: text.trim(), source: "typed" });

  /** Correct the last thing the farmer said: rewind to just before it and apply the corrected text. */
  const editLast = (text: string) => {
    const lastFarmer = [...turns].reverse().find((t) => t.who === "farmer");
    if (!lastFarmer || lastFarmer.who !== "farmer" || !text.trim()) return;
    opts.current.recognizer.abort();
    opts.current.speaker.stop();
    setTurns((ts) => ts.slice(0, ts.findIndex((t) => t.id === lastFarmer.id)));
    void apply({ type: "heard", text: text.trim() }, { text: text.trim(), source: "edited" }, lastFarmer.before);
  };

  return { reply, turns, status, interim, failure, demo, setDemo, micTap, tap, demoSay, typed, editLast };
}
