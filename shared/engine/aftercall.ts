// After the call: classify what the technician said, as repeated by the farmer.
// Anything about a medicine, a quantity or a dose is stored in the farmer's exact words, flagged,
// and never becomes a checklist step. The app never validates, corrects or recommends a dose.

import { MEDICINE_WORDS } from "../nlu/lexicon.ts";
import { hasAny, normalize } from "../nlu/text.ts";
import { scanNumbers } from "../nlu/numbers.ts";

export type TechStepKind = "action" | "medicine";

const QUANTITY_UNITS = [
  "ml", "ఎంఎల్", "ఎం ఎల్", "gram", "grams", "గ్రాము", "గ్రాములు", "kg", "కేజీ", "కేజీలు", "కిలో", "litre", "liter", "లీటర్", "లీటర్లు",
  "acre", "ఎకరా", "ఎకరానికి", "bag", "బస్తా", "బస్తాలు", "packet", "ప్యాకెట్", "bottle", "బాటిల్", "సీసా", "spoon", "చెంచా",
];

export function classifyTechStep(text: string): TechStepKind {
  const norm = normalize(text);
  if (hasAny(norm, MEDICINE_WORDS)) return "medicine";
  // A number with a quantity unit ("2 లీటర్లు", "500 గ్రాములు") is a quantity: flag it.
  if (scanNumbers(text).numbers.length > 0 && hasAny(norm, QUANTITY_UNITS)) return "medicine";
  return "action";
}

export const TECH_LABEL = {
  te: "టెక్నీషియన్ సలహా: రైతు గుర్తు చేసుకున్నది, నిర్ధారించలేదు",
  en: "Farmer's recollection of the technician's advice, not verified",
} as const;
/** How a reading entered in a conversation is described: the farmer read it from the meter and said it. */
export const READING_SOURCE = { te: "రైతు చెప్పింది, మీటర్ నుంచి చదివి", en: "told by the farmer, read from the meter" } as const;
export const MEDICINE_FLAG = { te: "టెక్నీషియన్‌తో మళ్ళీ నిర్ధారించుకోండి", en: "Confirm again with your technician" } as const;
