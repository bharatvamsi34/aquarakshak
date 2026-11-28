// Configuration comes only from environment variables. Nothing secret is ever sent to the browser:
// the client learns only whether a key is set.

import { resolve } from "node:path";

export interface ServerConfig {
  port: number;
  dbPath: string;
  webDist: string;
  sarvamApiKey: string | null;
  sarvamTtsModel?: string;
  sarvamTtsSpeaker?: string;
  speechProvider: "browser" | "sarvam";
  /** Local clip recording (npm run record). Off in Docker. */
  recorder: boolean;
  clipsDir: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env, argv: string[] = []): ServerConfig {
  const key = env.SARVAM_API_KEY?.trim() || null;
  const wanted = (env.SPEECH_PROVIDER ?? "").trim().toLowerCase();
  // Sarvam is used only when its key is present; otherwise the browser provider is the safe default.
  const speechProvider = wanted === "browser" ? "browser" : key ? "sarvam" : "browser";
  return {
    port: Number(env.PORT) || 8080,
    dbPath: env.DB_PATH || resolve(env.DATA_DIR || "data", "aquarakshak.sqlite"),
    webDist: env.WEB_DIST || resolve("web", "dist"),
    sarvamApiKey: key,
    sarvamTtsModel: env.SARVAM_TTS_MODEL?.trim() || undefined,
    sarvamTtsSpeaker: env.SARVAM_TTS_SPEAKER?.trim() || undefined,
    speechProvider,
    recorder: argv.includes("--recorder"),
    clipsDir: env.CLIPS_DIR || resolve("web", "public", "audio", "te"),
  };
}
