// Record the fixed Telugu clips (questions, digits, units, pond names) in a real voice, so the app
// can speak on laptops that have no Telugu voice, with no key. Saving works only under `npm run record`.

import { useEffect, useRef, useState } from "react";
import { loadManifest } from "../speech/speaker.ts";

interface ClipRow {
  id: string;
  te: string;
}

export function Recorder({ onHome }: { onHome: () => void }) {
  const [clips, setClips] = useState<ClipRow[]>([]);
  const [canSave, setCanSave] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [have, setHave] = useState<Record<string, string>>({});
  const [active, setActive] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [preview, setPreview] = useState<{ id: string; blob: Blob; url: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<"missing" | "all">("missing");
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);

  const refresh = async () => {
    const [list, m] = await Promise.all([fetch("/api/clips").then((r) => r.json() as Promise<{ recorder: boolean; clips: ClipRow[] }>), loadManifest()]);
    setClips(list.clips);
    setCanSave(list.recorder);
    setHave(m.clips);
    setLoaded(true);
  };
  useEffect(() => {
    void refresh();
    return () => stream.current?.getTracks().forEach((t) => t.stop());
  }, []);

  const startRec = async (id: string) => {
    setMsg(null);
    try {
      stream.current ??= await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const type = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
      const r = new MediaRecorder(stream.current, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => {
        setRecording(false);
        const blob = new Blob(chunks, { type: r.mimeType || "audio/webm" });
        setPreview({ id, blob, url: URL.createObjectURL(blob) });
        void new Audio(URL.createObjectURL(blob)).play();
      };
      rec.current = r;
      setActive(id);
      setRecording(true);
      r.start();
      window.setTimeout(() => r.state === "recording" && r.stop(), 8000);
    } catch (e) {
      setMsg(`Microphone not available: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const save = async () => {
    if (!preview) return;
    const res = await fetch(`/api/dev/clips/${preview.id}`, { method: "PUT", headers: { "content-type": preview.blob.type.split(";")[0] }, body: preview.blob });
    if (!res.ok) return setMsg(`Save failed (${res.status})`);
    setPreview(null);
    await refresh();
    // move to the next missing clip
    const next = clips.find((c) => c.id !== preview.id && !have[c.id]);
    setActive(next?.id ?? null);
  };

  const shown = clips.filter((c) => filter === "all" || !have[c.id]);
  const done = clips.filter((c) => have[c.id]).length;

  // On the live site the recorder is off: a short note, not a tool the public could poke at.
  if (loaded && !canSave) {
    return (
      <main className="screen recorder">
        <button type="button" className="link-btn" onClick={onHome}>← Home</button>
        <p className="en">Recording voice clips is off on this site. It is a one-time setup step, done on the developer's own computer.</p>
      </main>
    );
  }

  return (
    <main className="screen recorder">
      <button type="button" className="link-btn" onClick={onHome}>← Home</button>
      <h2>Telugu voice clips <span className="en">{done} / {clips.length} recorded</span></h2>
      <p className="en">
        Read each line in a calm, clear voice, one at a time. The app joins these clips to speak questions, numbers digit by digit,
        units and pond names on devices without a Telugu voice. {canSave ? "Saved clips go into web/public/audio/te; commit them." : "Saving is off: start the server with npm run record."}
      </p>
      {msg && <div className="error-banner">{msg}</div>}
      <div className="row">
        <button type="button" onClick={() => setFilter("missing")} disabled={filter === "missing"}>Missing only</button>
        <button type="button" onClick={() => setFilter("all")} disabled={filter === "all"}>All clips</button>
      </div>
      <ul className="clip-list">
        {shown.map((c) => (
          <li key={c.id} className={`clip ${active === c.id ? "active" : ""} ${have[c.id] ? "have" : ""}`}>
            <div className="clip-text">
              <span lang="te">{c.te}</span>
              <code>{c.id}</code>
            </div>
            <div className="clip-actions">
              {have[c.id] && <button type="button" onClick={() => void new Audio(`/audio/te/${have[c.id]}`).play()}>▶</button>}
              {recording && active === c.id ? (
                <button type="button" className="rec on" onClick={() => rec.current?.stop()}>■ Stop</button>
              ) : (
                <button type="button" className="rec" onClick={() => void startRec(c.id)} disabled={recording}>● Rec</button>
              )}
              {preview?.id === c.id && (
                <>
                  <button type="button" onClick={() => void new Audio(preview.url).play()}>▶ Take</button>
                  <button type="button" className="save" onClick={() => void save()} disabled={!canSave}>Save</button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
