/**
 * Grades per activity. The original value from the source is kept next to the label
 * shown, and `rank` orders grades within one scale for the "up to grade" filter.
 *
 * - Ski tours: Camptocamp's overall grade (`labande_global_rating`, the French alpine
 *   scale F … ED7) shown on the SAC ski scale, which uses the same steps:
 *   F = L, PD = WS, AD = ZS, D = S, TD = SS, ED = AS, ED4 and above = EX.
 * - Snowshoe tours: Camptocamp's snowshoe scale R1 … R5 shown on the SAC snowshoe scale
 *   as WT1 … WT5 (R1 = WT1 and so on; WT6 doesn't occur).
 */

export type GradeScale = "sac-ski" | "sac-snowshoe";

export interface Grade {
  scale: GradeScale;
  /** Shown in the UI, e.g. "WS+". */
  label: string;
  /** As the source gives it, e.g. "PD+". */
  original: string;
  /** Orders grades within a scale: higher is harder. */
  rank: number;
}

/** French alpine steps with their SAC ski scale labels, easiest first. */
const ALPINE_TO_SAC: readonly (readonly [string, string])[] = [
  ["F", "L"],
  ["PD", "WS"],
  ["AD", "ZS"],
  ["D", "S"],
  ["TD", "SS"],
  ["ED", "AS"],
];

/** Ranks per step: each step has "-", plain and "+". */
const RANKS_PER_STEP = 3;
const EXTREME_RANK = ALPINE_TO_SAC.length * RANKS_PER_STEP;

/** The SAC ski grade for Camptocamp's `labande_global_rating`, or null if unknown. */
export function skiGrade(original: string): Grade | null {
  if (/^ED[4-7]$/.test(original)) {
    return { scale: "sac-ski", label: "EX", original, rank: EXTREME_RANK };
  }
  const match = /^([A-Z]+)([+-]?)$/.exec(original);
  if (!match) {
    return null;
  }
  const [, step = "", modifier = ""] = match;
  const index = ALPINE_TO_SAC.findIndex(([alpine]) => alpine === step);
  const sac = ALPINE_TO_SAC[index];
  if (!sac) {
    return null;
  }
  // "-" ranks below the plain step, "+" above it.
  const offset = { "-": 0, "+": 2 }[modifier] ?? 1;
  return { scale: "sac-ski", label: `${sac[1]}${modifier}`, original, rank: index * RANKS_PER_STEP + offset };
}

/** The SAC snowshoe grade for Camptocamp's `snowshoe_rating` (R1 … R5), or null if unknown. */
export function snowshoeGrade(original: string): Grade | null {
  const match = /^R([1-5])$/.exec(original);
  if (!match) {
    return null;
  }
  const level = Number(match[1]);
  return { scale: "sac-snowshoe", label: `WT${level}`, original, rank: level };
}

/** A main grade with its "-" and "+" steps, for the grade chips, e.g. WS = WS-, WS, WS+. */
export interface GradeGroup {
  label: string;
  ranks: number[];
}

/** The main grades of a scale, easiest first. */
export function gradeGroups(scale: GradeScale): GradeGroup[] {
  if (scale === "sac-snowshoe") {
    return [1, 2, 3, 4, 5].map((level) => ({ label: `WT${level}`, ranks: [level] }));
  }
  const steps = ALPINE_TO_SAC.map(([, sac], index) => ({
    label: sac,
    ranks: [0, 1, 2].map((offset) => index * RANKS_PER_STEP + offset),
  }));
  return [...steps, { label: "EX", ranks: [EXTREME_RANK] }];
}
