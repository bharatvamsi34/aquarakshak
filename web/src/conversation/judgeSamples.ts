// Judge view: the voice stays Telugu, so a judge who does not speak Telugu answers by tapping a sample answer.
// The samples are the demo-mode phrases (DEMO_PHRASES): tapping one answers the step exactly as demo mode does.
import type { Step } from "../../../shared/engine/conversation.ts";
import type { Line } from "../../../shared/speech/lines.ts";
import { DEMO_PHRASES, type DemoPhrase } from "./demoPhrases.ts";

/** The sample answers for this step in Judge view: at every step that takes an answer; none when the conversation ended. */
export function judgeSamples(step: Step | undefined, judge: boolean, done: boolean): DemoPhrase[] {
  if (!judge || done || !step) return [];
  return DEMO_PHRASES[step] ?? [];
}

/** The engine's "not understood" and "not heard" lines, by id. */
const RETRY_LINES = new Set(["not_understood", "not_heard"]);

/** True when the app's reply asks again because it could not understand (or hear) the answer. */
export const isRetry = (lines: Line[]) => lines.some((l) => RETRY_LINES.has(l.id));
