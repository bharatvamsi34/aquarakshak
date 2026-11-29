import express, { type NextFunction, type Request, type Response } from "express";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Db } from "./db.ts";
import { ensureVisitor, nextDay, parseVisitorId, purgeIdleVisitors, resetVisitor, VISITOR_HEADER, type Visitor } from "./visitors.ts";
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

/** How often idle visitors are looked for. */
const PURGE_EVERY_MS = 60 * 60_000;

export function createApp(deps: AppDeps) {
  const { db, config, realNow = Date.now } = deps;
  // Visitors idle for 7 days are deleted with all their data: at start, then every hour.
  purgeIdleVisitors(db, realNow());
  const purgeTimer = setInterval(() => purgeIdleVisitors(db, realNow()), PURGE_EVERY_MS);
  purgeTimer.unref?.();

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  // Every API request carries the browser's anonymous visitor id. It scopes everything: ponds, diary,
  // readings, follow-ups, technician steps and summaries, Reset demo and the demo clock.
  // Not needed for the clip list and the local-only recorder, which hold no farm data.
  app.use("/api", (req, res, next) => {
    if (req.path === "/clips" || req.path.startsWith("/dev/")) return next();
    try {
      res.locals.visitor = ensureVisitor(db, parseVisitorId(req.get(VISITOR_HEADER)), realNow);
    } catch (err) {
      // drain the body before answering, or the client may see a reset connection instead of the 400
      let sent = false;
      const fail = () => {
        if (!sent) (sent = true), next(err);
      };
      req.resume();
      req.on("end", fail);
      if (req.readableEnded) fail();
      return;
    }
    next();
  });
  const visitorOf = (res: Response): Visitor => res.locals.visitor as Visitor;

  const pondOr404 = (v: Visitor, id: string) => {
    const pond = repo.getPond(db, v.id, id, v.clock.today());
    if (!pond) throw new HttpError(404, "pond not found");
    return pond;
  };

  app.get("/health", (_req, res) => {
    db.prepare("SELECT 1").get();
    res.json({ status: "ok" });
  });

  app.get("/api/config", (_req, res) => {
    const v = visitorOf(res);
    const body: AppConfig = {
      speechProvider: config.speechProvider,
      sarvamKeySet: Boolean(config.sarvamApiKey),
      today: v.clock.today(),
      dayOffset: v.clock.offsetDays,
    };
    res.json(body);
  });

  app.get("/api/ponds", (_req, res) => {
    const v = visitorOf(res);
    res.json(repo.listPonds(db, v.id, v.clock.today()));
  });

  app.get("/api/ponds/:id", (req, res) => {
    const v = visitorOf(res);
    res.json(repo.overview(db, v.id, pondOr404(v, req.params.id)));
  });

  app.get("/api/ponds/:id/diary", (req, res) => {
    const v = visitorOf(res);
    const pond = pondOr404(v, req.params.id);
    res.json({ pond, items: repo.diaryFor(db, v.id, pond.id) });
  });

  app.get("/api/ponds/:id/technician-summary", (req, res) => {
    const v = visitorOf(res);
    const pond = pondOr404(v, req.params.id);
    const diaryId = req.query.session ? Number(req.query.session) : null;
    if (diaryId !== null && !Number.isInteger(diaryId)) throw new HttpError(400, "bad session id");
    res.json(technicianSummary(db, v.id, v.clock, pond.id, diaryId));
  });

  app.get("/api/followups", (_req, res) => {
    res.json(repo.openConcerns(db, visitorOf(res).id));
  });

  app.post("/api/ponds/:id/sessions", (req, res) => {
    const v = visitorOf(res);
    const pond = pondOr404(v, req.params.id);
    const payload = sessionFrom(req.body, pond.id, v.clock.nowMs());
    res.status(201).json(saveSession(db, v.id, v.clock, payload));
  });

  app.post("/api/concerns/:id/followups", (req, res) => {
    const v = visitorOf(res);
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new HttpError(400, "bad concern id");
    const payload = followupFrom(req.body, id, v.clock.nowMs());
    res.status(201).json(saveFollowup(db, v.id, v.clock, payload));
  });

  app.get("/api/ponds/:id/tech-steps", (req, res) => {
    const v = visitorOf(res);
    res.json(techSteps(db, v.id, pondOr404(v, req.params.id).id));
  });

  app.post("/api/ponds/:id/tech-steps", (req, res) => {
    const v = visitorOf(res);
    const pond = pondOr404(v, req.params.id);
    const text = (req.body as { text?: unknown })?.text;
    if (typeof text !== "string") throw new HttpError(400, "text is required");
    res.status(201).json(saveTechStep(db, v.id, v.clock, pond.id, text));
  });

  app.post("/api/tech-steps/:id/done", (req, res) => {
    const v = visitorOf(res);
    const id = Number(req.params.id);
    const done = (req.body as { done?: unknown })?.done;
    if (!Number.isInteger(id) || typeof done !== "boolean") throw new HttpError(400, "id and done are required");
    res.json(tickTechStep(db, v.id, v.clock, id, done));
  });

  // Reset demo and Simulate next day act on this visitor's farm and clock only.
  app.post("/api/demo/reset", (_req, res) => {
    const v = visitorOf(res);
    resetVisitor(db, v);
    res.json({ ok: true, today: v.clock.today() });
  });

  app.post("/api/demo/next-day", (_req, res) => {
    const v = visitorOf(res);
    nextDay(db, v);
    res.json({ ok: true, today: v.clock.today(), dayOffset: v.clock.offsetDays });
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

  /** Stop the hourly cleanup (tests). */
  const stop = () => clearInterval(purgeTimer);
  return { app, stop };
}
