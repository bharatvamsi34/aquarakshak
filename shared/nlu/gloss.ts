// An English gloss for what the farmer said, built only from what the program understood
// (pond, symptoms, yes/no, numbers, parameter, unit). No translation model, nothing invented.

import { detectParam, detectPond, detectSymptoms, detectUnit, yesNo, type PondRef } from "./understand.ts";
import { scanNumbers } from "./numbers.ts";
import { SYMPTOMS } from "./lexicon.ts";
import { PARAM_EN } from "../speech/lines.ts";

export function glossFarmer(text: string, ponds: PondRef[]): string {
  const bits: string[] = [];
  const pm = detectPond(text, ponds);
  if (pm.kind === "one") bits.push(`Pond ${ponds.find((p) => p.id === pm.id)?.number}`);
  const symptoms = detectSymptoms(text);
  for (const code of symptoms) bits.push(SYMPTOMS.find((s) => s.code === code)!.en);
  // "తినడం లేదు" (not eating) contains the word for no: a report is not a yes/no answer
  const yn = symptoms.length ? null : yesNo(text);
  if (yn === "yes") bits.push("yes");
  else if (yn === "weak_yes") bits.push("yes (short, unclear)");
  else if (yn === "no") bits.push("no");
  const param = detectParam(text);
  if (param) bits.push(PARAM_EN[param]);
  const nums = scanNumbers(text).numbers.map((n) => n.value);
  if (nums.length) bits.push(`number${nums.length > 1 ? "s" : ""} ${nums.join(", ")}`);
  const unit = detectUnit(text);
  if (unit) bits.push(unit);
  return bits.length ? `understood: ${bits.join(" · ")}` : "not understood by the app";
}
