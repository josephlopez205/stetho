// Plain clinical wording for model output. Every page uses these so the language stays consistent.

/** The project's flag line: a label is flagged when 1 - p(label) is above this. */
export const QUERY = 0.5;
/** Display choice only: above this the disagreement is called "strong". */
export const STRONG = 0.9;

const ORGAN_NAMES: Record<string, string> = {
  bladder: "Bladder", "femur-left": "Left femur", "femur-right": "Right femur", heart: "Heart",
  "kidney-left": "Left kidney", "kidney-right": "Right kidney", liver: "Liver",
  "lung-left": "Left lung", "lung-right": "Right lung", pancreas: "Pancreas", spleen: "Spleen",
};

const FINDING_NAMES: Record<string, string> = { pleural: "Pleural thickening", edema: "Oedema" };

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "femur-left" -> "Left femur". Left and right follow the MedMNIST labels. */
export const organName = (id: string) => ORGAN_NAMES[id] ?? capital(id.replace(/-/g, " "));
/** The same, lower-cased for use mid-sentence: "left femur". */
export const organLower = (id: string) => organName(id).toLowerCase();
export const findingName = (id: string) => FINDING_NAMES[id] ?? capital(id);

/** "over 99% sure", "under 1% sure" or "62% sure". */
export function sure(p: number) {
  if (p >= 0.995) return "over 99% sure";
  if (p < 0.005) return "under 1% sure";
  return `${Math.round(p * 100)}% sure`;
}

/** Compact percentage for lists: ">99%", "<1%" or "62%". */
export function pct(p: number) {
  if (p >= 0.995) return ">99%";
  if (p < 0.005) return "<1%";
  return `${Math.round(p * 100)}%`;
}

export type Band = "Strong disagreement" | "Some disagreement" | "Agrees";

/** The disagreement score (1 - p(label)) in words. */
export function band(score: number): Band {
  if (score > STRONG) return "Strong disagreement";
  if (score > QUERY) return "Some disagreement";
  return "Agrees";
}

export const flagged = (score: number) => score > QUERY;

/** 0.863 -> "86 in 100". */
export const inHundred = (x: number) => `${Math.round(x * 100)} in 100`;
