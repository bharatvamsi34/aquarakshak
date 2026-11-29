// Demo mode: large sample phrases to tap when speech recognition is unavailable.
// They drive the same state machine and are always labelled as tapped, never as heard.

import type { Step } from "../../../shared/engine/conversation.ts";

export interface DemoPhrase {
  te: string;
  en: string;
}

const YES_NO: DemoPhrase[] = [
  { te: "అవును", en: "Yes" },
  { te: "కాదు", en: "No" },
];

export const DEMO_PHRASES: Partial<Record<Step, DemoPhrase[]>> = {
  report: [
    { te: "రెండో చెరువులో రొయ్యలు మేత తినడం లేదు, నీళ్ల రంగు మారింది.", en: "Prawns in Pond 2 are off-feed; water colour changed." },
    { te: "ఒకటో చెరువులో చెక్ ట్రేలో మేత మిగిలింది.", en: "Feed left in the check tray in Pond 1." },
    { te: "రొయ్యలు మేత తినడం లేదు.", en: "Prawns are off-feed (no pond named)." },
  ],
  confirm_pond: YES_NO,
  ask_pond: [
    { te: "రెండో చెరువు", en: "Pond 2" },
    { te: "ఒకటో చెరువు", en: "Pond 1" },
  ],
  ask_since: [
    { te: "రెండు రోజుల నుంచి", en: "Since two days" },
    { te: "నిన్నటి నుంచి", en: "Since yesterday" },
  ],
  ask_feed: [
    { te: "నిన్న 24 కేజీలు వేశాను", en: "Gave 24 kg yesterday" },
    { te: "తెలియదు", en: "Don't know" },
  ],
  confirm_feed: YES_NO,
  ask_tested: YES_NO,
  ask_reading: [
    { te: "ఆక్సిజన్ 2.8", en: "Oxygen 2.8" },
    { te: "ఆక్సిజన్ 5.0", en: "Oxygen 5.0" },
    { te: "పీహెచ్ 8.1", en: "pH 8.1" },
    { te: "ఆక్సిజన్ రెండు ఎనిమిది", en: "“Oxygen two eight” (unclear on purpose)" },
    { te: "తర్వాత", en: "Later / skip" },
  ],
  ask_param: [
    { te: "ఆక్సిజన్", en: "Oxygen" },
    { te: "పీహెచ్", en: "pH" },
  ],
  ask_unit: [
    { te: "mg per litre", en: "mg/L" },
    { te: "పి పి ఎం", en: "ppm" },
  ],
  confirm_reading: [...YES_NO, { te: "కాదు, 2.6", en: "No, 2.6 (correction)" }],
  ask_more: YES_NO,
  ask_save: YES_NO,
  save_retry: YES_NO,
  fu_feeding: [
    { te: "బాగా తింటున్నాయి", en: "Eating well" },
    { te: "ఇంకా తినడం లేదు", en: "Still not eating" },
  ],
  fu_measured: YES_NO,
  ac_step: [
    { te: "ఈ సాయంత్రం మళ్ళీ నీళ్లు టెస్ట్ చేయండి", en: "Test the water again this evening" },
    { te: "రాత్రంతా ఏరేటర్లు నడపండి", en: "Run the aerators all night" },
    { te: "ఎకరానికి 2 లీటర్లు మందు చల్లండి", en: "Spray 2 litres of medicine per acre (stored verbatim, flagged)" },
    { te: "అంతే", en: "That's all" },
  ],
  ac_confirm: YES_NO,
  ac_more: YES_NO,
  cl_item: YES_NO,
};
