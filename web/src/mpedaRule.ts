// The one verified rule, in the exact words the app's warning card uses, with its source.
// Shared by the warning card (GuidancePanel) and the Judge view's "Safety rules active" strip,
// so the two can never word it differently.
import { MPEDA_SOURCE } from "../../shared/safety.ts";

export const MPEDA_RULE = {
  te: "కరిగిన ఆక్సిజన్ 4 నుంచి 6 ppm ఉండాలి. 4 కంటే తక్కువైతే, ముఖ్యంగా రాత్రి, తెల్లవారుజామున, ఏరేషన్ ఇవ్వాలి.",
  en: "Dissolved oxygen 4–6 ppm (mg/L) recommended; aeration advised below 4 ppm at night and early morning.",
  source: MPEDA_SOURCE,
} as const;
