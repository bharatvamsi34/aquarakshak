// Pre-recorded Telugu clips: files under web/public/audio/te plus a manifest the web app reads.
// The recorder endpoint exists only when the server is started with --recorder (local use, never in Docker).

import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CLIPS } from "../../shared/speech/lines.ts";

const EXT_BY_TYPE: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};
const EXTS = new Set(Object.values(EXT_BY_TYPE));

export const clipExt = (contentType: string | undefined) => EXT_BY_TYPE[(contentType ?? "").split(";")[0].trim()] ?? null;

export function isClipId(id: string): boolean {
  return CLIPS.has(id) && /^[a-z0-9_]+$/.test(id);
}

/** Rebuild manifest.json from the files present: clip id → file name. */
export function writeManifest(dir: string): Record<string, string> {
  mkdirSync(dir, { recursive: true });
  const clips: Record<string, string> = {};
  for (const f of readdirSync(dir).sort()) {
    const m = /^([a-z0-9_]+)\.([a-z0-9]+)$/.exec(f);
    if (m && EXTS.has(m[2]) && isClipId(m[1])) clips[m[1]] = f;
  }
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ clips }, null, 2) + "\n");
  return clips;
}

/** Save one clip to every target directory (source folder, and the built app so it plays at once). */
export function saveClip(dirs: string[], id: string, ext: string, data: Buffer): void {
  for (const dir of dirs) {
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    // one file per clip: drop an older recording in another format
    for (const f of readdirSync(dir)) if (f.startsWith(id + ".") && f !== `${id}.${ext}`) rmSync(join(dir, f), { force: true });
    writeFileSync(join(dir, `${id}.${ext}`), data);
    writeManifest(dir);
  }
}
