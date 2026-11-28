// One-time generation of the pre-recorded Telugu clips with Sarvam text-to-speech.
// Run on your own machine:  SARVAM_API_KEY=... npm run clips:sarvam   (add -- --all to redo every clip)
// The key is read from the environment only and is never written anywhere. Commit the audio files, not the key.

import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { CLIPS } from "../shared/speech/lines.ts";
import { sarvamTts } from "../server/src/sarvam.ts";
import { writeManifest } from "../server/src/clips.ts";

const key = process.env.SARVAM_API_KEY?.trim();
if (!key) {
  console.error("Set SARVAM_API_KEY in your environment first. Nothing was changed.");
  process.exit(1);
}
const dir = resolve(process.env.CLIPS_DIR || join("web", "public", "audio", "te"));
const all = process.argv.includes("--all");
const have = new Set(existsSync(dir) ? readdirSync(dir).map((f) => f.split(".")[0]) : []);
const todo = [...CLIPS.entries()].filter(([id]) => all || !have.has(id));

console.log(`${todo.length} of ${CLIPS.size} clips to generate into ${dir}`);
const opts = { apiKey: key, ttsModel: process.env.SARVAM_TTS_MODEL || undefined, ttsSpeaker: process.env.SARVAM_TTS_SPEAKER || undefined };
let done = 0;
for (const [id, te] of todo) {
  try {
    const audio = await sarvamTts(opts, te);
    writeFileSync(join(dir, `${id}.mp3`), audio);
    done++;
    console.log(`✓ ${id}  ${te}`);
  } catch (err) {
    console.error(`✗ ${id}: ${err instanceof Error ? err.message : String(err)}`);
  }
  await new Promise((r) => setTimeout(r, 1100)); // stay under 60 requests a minute
}
const manifest = writeManifest(dir);
console.log(`Generated ${done}. Manifest now lists ${Object.keys(manifest).length} of ${CLIPS.size} clips.`);
