import express, { type NextFunction, type Request, type Response } from "express";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Db } from "./db.ts";
import { getMeta, setMeta } from "./db.ts";
import { Clock } from "./clock.ts";
import { seedSample } from "./seed.ts";
import type { ServerConfig } from "./config.ts";
import * as repo from "./repo.ts";
import { HttpError } from "./errors.ts";
import { saveFollowup, saveSession, saveTechStep, techSteps, tickTechStep } from "./records.ts";
import { followupFrom, sessionFrom } from "./validate.ts";
import { clipExt, isClipId, saveClip } from "./clips.ts";
import { technicianSummary } from "./summary.ts";
import { sarvamStt, sarvamTts, TtsCache } from "./sarvam.ts";
import { CLIPS } from "../../shared/speech/lines.ts";
import type { AppConfig } from "../../shared/types.ts";

export interface AppDeps {
  db: Db;
  config: ServerConfig;
  realNow?: () => number;
  /** For tests: stands in for the network when calling Sarvam. */
  fetchImpl?: typeof fetch;
}

export { HttpError };

export function createApp(deps: AppDeps) {
  const { db, config, realNow = Date.now } = deps;
  const clock = new Clock(Number(getMeta(db, "day_offset") ?? 0), realNow);
  const pondCount = db.prepare("SELECT COUNT(*) AS n FROM ponds").get() as { n: number };
  if (Number(pondCount.n) === 0) seedSample(db, clock.today());

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  const pondOr404 = (id: string) => {
    const pond = repo.getPond(db, id, clock.today());
    if (!pond) throw new HttpError(404, "pond not found");
    return pond;
  };

  app.get("/health", (_req, res) => {
    db.prepare("SELECT 1").get();
    res.json({ status: "ok" });
  });

  app.get("/api/config", (_req, res) => {
    const body: AppConfig = {
      speechProvider: config.speechProvider,
      sarvamKeySet: Boolean(config.sarvamApiKey),
      today: clock.today(),
      dayOffset: clock.offsetDays,
    };
    res.json(body);
  });

  app.get("/api/ponds", (_req, res) => {
    res.json(repo.listPonds(db, clock.today()));
  });

  app.get("/api/ponds/:id", (req, res) => {
    res.json(repo.overview(db, pondOr404(req.params.id)));
  });

  app.get("/api/ponds/:id/diary", (req, res) => {
    const pond = pondOr404(req.params.id);
    res.json({ pond, items: repo.diaryFor(db, pond.id) });
  });

  app.get("/api/ponds/:id/technician-summary", (req, res) => {
    const pond = pondOr404(req.params.id);
    const diaryId = req.query.session ? Number(req.query.session) : null;
    if (diaryId !== null && !Number.isInteger(diaryId)) throw new HttpError(400, "bad session id");
    res.json(technicianSummary(db, clock, pond.id, diaryId));
  });

  app.get("/api/followups", (_req, res) => {
    res.json(repo.openConcerns(db));
  });

  app.post("/api/ponds/:id/sessions", (req, res) => {
    const pond = pondOr404(req.params.id);
    const payload = sessionFrom(req.body, pond.id, clock.nowMs());
    res.status(201).json(saveSession(db, clock, payload));
  });

  app.post("/api/concerns/:id/followups", (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new HttpError(400, "bad concern id");
    const payload = followupFrom(req.body, id, clock.nowMs());
    res.status(201).json(saveFollowup(db, clock, payload));
  });

  app.get("/api/ponds/:id/tech-steps", (req, res) => {
    res.json(techSteps(db, pondOr404(req.params.id).id));
  });

  app.post("/api/ponds/:id/tech-steps", (req, res) => {
    const pond = pondOr404(req.params.id);
    const text = (req.body as { text?: unknown })?.text;
    if (typeof text !== "string") throw new HttpError(400, "text is required");
    res.status(201).json(saveTechStep(db, clock, pond.id, text));
  });

  app.post("/api/tech-steps/:id/done", (req, res) => {
    const id = Number(req.params.id);
    const done = (req.body as { done?: unknown })?.done;
    if (!Number.isInteger(id) || typeof done !== "boolean") throw new HttpError(400, "id and done are required");
    res.json(tickTechStep(db, clock, id, done));
  });

  app.post("/api/demo/reset", (_req, res) => {
    clock.offsetDays = 0;
    setMeta(db, "day_offset", "0");
    seedSample(db, clock.today());
    res.json({ ok: true, today: clock.today() });
  });

  app.post("/api/demo/next-day", (_req, res) => {
    clock.offsetDays += 1;
    setMeta(db, "day_offset", String(clock.offsetDays));
    res.json({ ok: true, today: clock.today(), dayOffset: clock.offsetDays });
  });

  // ---- Sarvam speech proxy (only when SARVAM_API_KEY is set) ----
  const sarvam = config.sarvamApiKey
    ? { apiKey: config.sarvamApiKey, ttsModel: config.sarvamTtsModel, ttsSpeaker: config.sarvamTtsSpeaker, fetchImpl: deps.fetchImpl }
    : null;
  const ttsCache = new TtsCache();
  const needKey = () => {
    if (!sarvam) throw new HttpError(503, "Sarvam: key not set");
    return sarvam;
  };

  app.post("/api/speech/stt", express.raw({ type: ["audio/*", "video/webm"], limit: "3mb" }), async (req, res) => {
    const o = needKey();
    if (!Buffer.isBuffer(req.body) || req.body.length < 200) throw new HttpError(400, "no audio received");
    const text = await sarvamStt(o, req.body, String(req.headers["content-type"] ?? "audio/webm"));
    res.json({ text });
  });

  app.post("/api/speech/tts", async (req, res) => {
    const o = needKey();
    const text = (req.body as { text?: unknown })?.text;
    if (typeof text !== "string" || !text.trim() || text.length > 600) throw new HttpError(400, "text must be 1 to 600 characters");
    let audio = ttsCache.get(text);
    if (!audio) {
      audio = await sarvamTts(o, text);
      ttsCache.set(text, audio);
    }
    res.type("audio/mpeg").set("cache-control", "private, max-age=86400").send(audio);
  });

  // ---- Pre-recorded Telugu clips ----
  app.get("/api/clips", (_req, res) => {
    res.json({ recorder: config.recorder, clips: [...CLIPS.entries()].map(([id, te]) => ({ id, te })) });
  });
  if (config.recorder) {
    const targets = [config.clipsDir, join(config.webDist, "audio", "te")].filter((d, i, a) => a.indexOf(d) === i);
    app.put("/api/dev/clips/:id", express.raw({ type: "audio/*", limit: "2mb" }), (req, res) => {
      const id = String(req.params.id);
      if (!isClipId(id)) throw new HttpError(404, "unknown clip");
      const ext = clipExt(req.headers["content-type"]);
      if (!ext) throw new HttpError(415, "send audio/webm, audio/ogg, audio/mpeg or audio/wav");
      if (!Buffer.isBuffer(req.body) || req.body.length < 200) throw new HttpError(400, "recording is empty");
      saveClip(existsSync(config.webDist) ? targets : [config.clipsDir], id, ext, req.body);
      res.json({ ok: true, id });
    });
  }

  app.use("/api", (req, res) => {
    // Read and discard any request body first: answering before it is read can reset the
    // connection, so the client would see a dropped connection instead of a clean 404.
    req.resume();
    req.on("end", () => res.status(404).json({ error: "not found" }));
    if (req.readableEnded) res.status(404).json({ error: "not found" });
  });

  // The built web app. In development Vite serves it instead.
  const index = join(config.webDist, "index.html");
  if (existsSync(index)) {
    app.use(express.static(config.webDist, { index: false, maxAge: "1h" }));
    app.use((req, res, next) => {
      if (req.method !== "GET") return next();
      res.sendFile(index);
    });
  } else {
    app.get("/", (_req, res) => {
      res.type("text").send("AquaRakshak API is running. Build the web app (npm run build) to serve the UI here.");
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = err instanceof HttpError ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: err instanceof Error && status !== 500 ? err.message : "internal error" });
  });

  return { app, clock };
}
