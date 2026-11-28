// The only water-quality rule the app knows. Everything else is "reference not yet configured".
// Source: MPEDA Better Management Practices: dissolved oxygen 4–6 ppm recommended,
// aeration advised below 4 ppm at night and early morning. ppm and mg/L are treated as the same.

import type { Param, Unit } from "./types.ts";

export const MPEDA_SOURCE = {
  label: "Source: MPEDA Better Management Practices",
  url: "https://mpeda.gov.in/?page_id=728",
} as const;

export const DO_LOW_THRESHOLD = 4; // mg/L (= ppm)

export const DEMONSTRATIVE_NOTICE = "Guidance is demonstrative until reviewed by a qualified expert.";

export type DoStatus = "low" | "ok";

/** Only for a confirmed DO in mg/L or ppm. */
export function doStatus(value: number, unit: Unit): DoStatus {
  if (unit !== "mg/L" && unit !== "ppm") throw new Error("DO must be in mg/L or ppm");
  return value < DO_LOW_THRESHOLD ? "low" : "ok";
}

/** Physically possible ranges. Values outside are rejected and the farmer is asked again. Not thresholds. */
const POSSIBLE: Record<Param, { min: number; max: number }> = {
  do: { min: 0, max: 20 },
  ph: { min: 0, max: 14 },
  temp: { min: 0, max: 45 },
  salinity: { min: 0, max: 60 },
  ammonia: { min: 0, max: 10 },
};

export function isPossible(param: Param, value: number): boolean {
  const r = POSSIBLE[param];
  return Number.isFinite(value) && value >= r.min && value <= r.max;
}

export const UNITS_FOR: Record<Param, Unit[]> = {
  do: ["mg/L", "ppm"],
  ph: ["pH"],
  temp: ["°C"],
  salinity: ["ppt"],
  ammonia: ["mg/L", "ppm"],
};

/** Parameters with a configured reference. Only DO. */
export function hasReference(param: Param): boolean {
  return param === "do";
}

/**
 * Disease names and treatment words that must never appear in the app's own guidance or summaries.
 * (The refusal line may say "medicines or doses" to explain what the app cannot do; guidance may not.)
 */
export const FORBIDDEN_GUIDANCE_WORDS = [
  "antibiotic", "dosage", "WSSV", "white spot", "vibrio", "EHP", "EMS", "AHPND", "white gut",
  "running mortality", "infection", "probiotic", "తెల్ల మచ్చ", "వైరస్", "బాక్టీరియా", "యాంటీబయాటిక్",
];
