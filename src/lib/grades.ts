/**
 * Grades per activity. The original value from the source is kept next to the label
 * shown, and `rank` orders grades within one scale for the "up to grade" filter.
 *
 * - Ski tours: Camptocamp's overall grade (`labande_global_rating`, the French alpine
 *   scale F … ED7) shown on the SAC ski scale, which uses the same steps:
 *   F = L, PD = WS, AD = ZS, D = S, TD = SS, ED = AS, ED4 and above = EX.
 * - Snowshoe tours: Camptocamp's snowshoe scale R1 … R5 shown on the SAC snowshoe scale
 *   as WT1 … WT5 (R1 = WT1 and so on; WT6 doesn't occur). No official conversion exists.
 * - swisstopo and the SAC give both kinds on the SAC's scales, snowshoe tours with "-" and "+" too.
 * - Hikes: the SAC hiking scale T1 … T6, as Camptocamp gives it (`hiking_rating`).
 * - Via ferratas: the K scale K1 … K6 (`via_ferrata_rating`).
 * - Alpine tours: Camptocamp's overall grade (`global_rating`, F … ED7) on the SAC alpine
 *   scale, with the same steps as the ski scale (F = L … ED = AS, ED4 and above = EX).
 * - Rock climbing: the French scale (`rock_free_rating`, 2 … 9c+).
 * - Ice climbing: the WI scale (`ice_rating`, 2 … 7+), shown as WI2 … WI7+.
 * - Mountain bike tours: Camptocamp's descent grade (`mtb_down_rating`, V1 … V5), shown as
 *   given. The filter groups it in three, as trail maps group the singletrail scale (STS):
 *   easy = V1–V2 (about S0–S1), medium = V3 (S2), difficult = V4–V5 (S3–S5). There is no
 *   official conversion; this reads Camptocamp's descriptions next to the STS's.
 *   Mountainbikeland's technique (easy, medium, difficult) is shown as S0, S1 and S2.
 * - Cross-country trails and cycling tours: SchweizMobil's easy, medium and difficult, in words.
 */

import type { Locale, Messages } from "./i18n";

export const GRADE_SCALES = [
  "sac-ski",
  "sac-snowshoe",
  "sac-hiking",
  "via-ferrata",
  "sac-alpine",
  "french-rock",
  "wi-ice",
  "mtb-descent",
  "cross-country",
  "cycling",
] as const;

export type GradeScale = (typeof GRADE_SCALES)[number];

export interface Grade {
  scale: GradeScale;
  /** With the SAC's German letters, e.g. "WS+", or an English word ("easy"); `gradeIn` has the page's language. */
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

/** The letters of a step in the SAC's French and English tours; in Italian, it writes MD ("molto difficile") for TD. */
const letterIn = (alpine: string, locale: Locale) => (locale === "it" && alpine === "TD" ? "MD" : alpine);

/**
 * A grade's label in a language: "WS+" is "PD+" outside German, as the SAC writes it, and a level of
 * fitness is a word. The other scales are the same in every language.
 */
export function gradeIn({ locale, tour }: Pick<Messages, "locale" | "tour">, label: string): string {
  const level = fitnessLevel(label);
  if (level) {
    return tour.levels[level];
  }
  const [, step, modifier = ""] = /^([A-Z]+)([+-]?)$/.exec(label) ?? [];
  const alpine = ALPINE_TO_SAC.find(([, sac]) => sac === step)?.[0];
  return locale === "de" || alpine === undefined ? label : `${letterIn(alpine, locale)}${modifier}`;
}

/** Ranks per step: each step has "-", plain and "+". */
const RANKS_PER_STEP = 3;
const EXTREME_RANK = ALPINE_TO_SAC.length * RANKS_PER_STEP;

/** The SAC ski grade for Camptocamp's `labande_global_rating`, or null if unknown. */
export function skiGrade(original: string): Grade | null {
  return frenchAlpine(original, "sac-ski");
}

/** A grade already on the SAC ski scale (L … AS+), or null if unknown. */
export function sacSkiGrade(original: string): Grade | null {
  const [, step = "", modifier = ""] = /^([A-Z]+)([+-]?)$/.exec(original) ?? [];
  const alpine = ALPINE_TO_SAC.find(([, sac]) => sac === step)?.[0];
  const grade = alpine === undefined ? null : skiGrade(`${alpine}${modifier}`);
  return grade && { ...grade, original };
}

/** The SAC alpine grade for Camptocamp's `global_rating`, or null if unknown. */
export function alpineGrade(original: string): Grade | null {
  return frenchAlpine(original, "sac-alpine");
}

/** A grade of the French alpine scale on one of the SAC scales with the same steps. */
function frenchAlpine(original: string, scale: "sac-ski" | "sac-alpine"): Grade | null {
  if (/^ED[4-7]$/.test(original)) {
    return { scale, label: "EX", original, rank: EXTREME_RANK };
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
  return { scale, label: `${sac[1]}${modifier}`, original, rank: index * RANKS_PER_STEP + offset };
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

/** How far "-" and "+" rank from their snowshoe grade: `grade_rank` holds a quarter exactly. */
const WT_MODIFIER_RANK = 0.25;

/** A grade already on the SAC snowshoe scale (WT1 … WT6, with "-" and "+"), or null if unknown. */
export function sacSnowshoeGrade(original: string): Grade | null {
  const match = /^WT([1-6])([+-]?)$/.exec(original);
  if (!match) {
    return null;
  }
  const offset = { "-": -WT_MODIFIER_RANK, "+": WT_MODIFIER_RANK }[match[2] ?? ""] ?? 0;
  return { scale: "sac-snowshoe", label: original, original, rank: Number(match[1]) + offset };
}

const SNOWSHOE_TRAIL_GRADES = {
  leicht: { label: "WT1", rank: 1 },
  mittel: { label: "WT2", rank: 2 },
  schwer: { label: "WT3", rank: 3 },
} as const;

/**
 * The technique of ASTRA's signposted snowshoe trails on the SAC snowshoe scale. No official conversion exists; from
 * SchweizMobil's manual "Schwierigkeitsgrade Langsamverkehr" (2020, page 9): leicht is not steep and mostly safe
 * ground, mittel moderately steep and exposed in places, schwer often steep and exposed. WT1 and WT2 are equally
 * steep, but only WT1 has no avalanche danger, which leicht doesn't promise: WT1 is the easier of the two.
 */
export function snowshoeTrailGrade(original: keyof typeof SNOWSHOE_TRAIL_GRADES): Grade {
  return { scale: "sac-snowshoe", ...SNOWSHOE_TRAIL_GRADES[original], original };
}

/** The SAC hiking grade (T1 … T6), or null if unknown. */
export function hikingGrade(original: string): Grade | null {
  return numbered(original, /^T([1-6])$/, "sac-hiking", "T");
}

const WANDERLAND_GRADES = {
  easy: { label: "T1", rank: 1 },
  medium: { label: "T2", rank: 2 },
  difficult: { label: "T4", rank: 4 },
} as const;

/**
 * The technique of ASTRA's Wanderland on the SAC hiking scale, from SchweizMobil's manual
 * "Schwierigkeitsgrade Langsamverkehr" (2020, page 3): easy is a yellow trail, up to T1; medium a
 * white-red-white one, T2 to T3; difficult a white-blue-white one, T4 to T5 (none so far); the easier one counts.
 */
export function wanderlandGrade(original: keyof typeof WANDERLAND_GRADES): Grade {
  return { scale: "sac-hiking", ...WANDERLAND_GRADES[original], original };
}

/** How hard a barrier-free trail is in a wheelchair, easiest first. */
export const BARRIER_FREE_LEVELS = ["easy", "medium", "difficult"] as const;
export type BarrierFreeLevel = (typeof BARRIER_FREE_LEVELS)[number];

/** ASTRA's type of a barrier-free trail, before its level: "handicap-medium". */
const BARRIER_FREE = "handicap-";

/** A barrier-free trail of Wanderland: T1 on foot whatever its level, which rates it for wheelchairs. */
export function barrierFreeGrade(level: BarrierFreeLevel): Grade {
  return { scale: "sac-hiking", label: "T1", rank: 1, original: BARRIER_FREE + level };
}

/** A trail's level for wheelchairs, from the grade its source gives; null for one that isn't barrier-free. */
export function barrierFreeLevel(original: string): BarrierFreeLevel | null {
  return BARRIER_FREE_LEVELS.find((level) => original === BARRIER_FREE + level) ?? null;
}

/** The via ferrata grade (K1 … K6), or null if unknown. */
export function viaFerrataGrade(original: string): Grade | null {
  return numbered(original, /^K([1-6])$/, "via-ferrata", "K");
}

function numbered(original: string, pattern: RegExp, scale: GradeScale, prefix: string): Grade | null {
  const match = pattern.exec(original);
  if (!match) {
    return null;
  }
  const level = Number(match[1]);
  return { scale, label: `${prefix}${level}`, original, rank: level };
}

const ROCK_LETTERS = ["a", "b", "c"];
/** Ranks per number of the French rock scale: a, a+, b, b+, c, c+. */
const ROCK_RANKS_PER_NUMBER = ROCK_LETTERS.length * 2;
const ROCK_NUMBERS = [2, 3, 4, 5, 6, 7, 8, 9];
const ROCK_LOWEST = 2;

/** The French rock grade (2, 3a … 9c+), or null if unknown. */
export function rockGrade(original: string): Grade | null {
  const match = /^([2-9])(?:([abc])(\+?))?$/.exec(original);
  if (!match) {
    return null;
  }
  const [, number = "", letter, plus] = match;
  // A bare number (Camptocamp has "2") ranks with its "a".
  const step = letter ? ROCK_LETTERS.indexOf(letter) * 2 + (plus ? 1 : 0) : 0;
  const rank = (Number(number) - ROCK_LOWEST) * ROCK_RANKS_PER_NUMBER + step;
  return { scale: "french-rock", label: original, original, rank };
}

/** The WI ice grade (2 … 7+), shown as WI2 … WI7+, or null if unknown. */
export function iceGrade(original: string): Grade | null {
  const match = /^([1-7])(\+?)$/.exec(original);
  if (!match) {
    return null;
  }
  const [, level = "", plus] = match;
  return { scale: "wi-ice", label: `WI${original}`, original, rank: Number(level) * 2 + (plus ? 1 : 0) };
}

/**
 * Camptocamp's mountain bike descent grade (V1 … V5) on the singletrail scale (S0 … S5), or null
 * if unknown. No official conversion exists; from Camptocamp's descriptions, V1–V4 match S0–S3
 * one step apart, and V5 ("trials riders only, otherwise carry") spans S4 and S5, of which the easier one counts.
 */
export function mtbGrade(original: string): Grade | null {
  const match = /^V([1-5])$/.exec(original);
  if (!match) {
    return null;
  }
  const rank = Number(match[1]);
  return { scale: "mtb-descent", label: `S${rank - 1}`, original, rank };
}

const MOUNTAINBIKELAND_GRADES = { easy: "S0", medium: "S1", difficult: "S2" } as const;

/**
 * The technique of ASTRA's Mountainbikeland as a singletrail grade, on the same ranks as
 * `mtbGrade`. From SchweizMobil's manual "Schwierigkeitsgrade Langsamverkehr" (2020, page 5):
 * easy goes up to S0, medium up to S1, difficult as a rule up to S2 and exceptionally S3.
 */
export function mountainbikelandGrade(original: keyof typeof MOUNTAINBIKELAND_GRADES): Grade {
  const label = MOUNTAINBIKELAND_GRADES[original];
  return { scale: "mtb-descent", label, original, rank: Number(label[1]) + 1 };
}

/** SchweizMobil's levels of fitness, of cross-country trails and cycling tours, easiest first. */
const FITNESS_LEVELS = ["easy", "medium", "difficult"] as const;

type FitnessLevel = (typeof FITNESS_LEVELS)[number];

/**
 * SchweizMobil's level of a cross-country trail. It rates fitness, not technique: from its manual "Schwierigkeitsgrade
 * Langsamverkehr" (2020, page 10), easy is up to 8 km and 100 m of ascent, medium up to 16 km and 200 m.
 */
export function crossCountryGrade(original: FitnessLevel): Grade {
  return fitnessGrade("cross-country", original);
}

/**
 * The fitness a stage of ASTRA's Veloland takes, by length and ascent: the file has no technique. In December 2026 easy
 * stages had up to 39 km and 400 m of ascent, medium ones up to 60 km and 900 m.
 */
export function cyclingGrade(original: FitnessLevel): Grade {
  return fitnessGrade("cycling", original);
}

function fitnessGrade(scale: GradeScale, original: FitnessLevel): Grade {
  return { scale, label: original, original, rank: FITNESS_LEVELS.indexOf(original) + 1 };
}

/** The level of a cross-country trail or a cycling tour, from its label; null for another activity's grade. */
export function fitnessLevel(label: string): FitnessLevel | null {
  return FITNESS_LEVELS.find((level) => level === label) ?? null;
}

/** What ASTRA's data calls a level, by the word for it in the dictionaries (`tour.levels`). */
const LEVELS = {
  easy: "easy",
  medium: "medium",
  difficult: "difficult",
  leicht: "easy",
  mittel: "medium",
  schwer: "difficult",
} as const;

export type LevelWord = (typeof LEVELS)[keyof typeof LEVELS];

/**
 * What a source gives for a grade that Gipfelfenster converts to another scale: ASTRA's word or Camptocamp's step
 * (R2, V3). Null for a grade shown as its source has it, or whose scale has the same steps under other letters.
 */
export function convertedFrom({
  label,
  original,
}: Pick<Grade, "label" | "original">): { word: LevelWord } | { step: string } | null {
  if (label === original) {
    return null;
  }
  if (original in LEVELS) {
    return { word: LEVELS[original as keyof typeof LEVELS] };
  }
  return /^[RV][1-5]$/.test(original) ? { step: original } : null;
}

/** A main grade with its "-" and "+" steps, for the grade slider, e.g. WS = WS-, WS, WS+. */
export interface GradeGroup {
  label: string;
  ranks: number[];
}

/** The main grades of a scale, easiest first. */
export function gradeGroups(scale: GradeScale): GradeGroup[] {
  switch (scale) {
    case "sac-snowshoe":
      // WT6 too, though Camptocamp's grades stop at R5 (WT5).
      return [1, 2, 3, 4, 5, 6].map((level) => ({
        label: `WT${level}`,
        ranks: [level - WT_MODIFIER_RANK, level, level + WT_MODIFIER_RANK],
      }));
    case "sac-hiking":
      return [1, 2, 3, 4, 5, 6].map((level) => ({ label: `T${level}`, ranks: [level] }));
    case "via-ferrata":
      return [1, 2, 3, 4, 5, 6].map((level) => ({ label: `K${level}`, ranks: [level] }));
    case "french-rock":
      // One group per number: 6 = 6a … 6c+.
      return ROCK_NUMBERS.map((number, index) => ({
        label: String(number),
        ranks: Array.from({ length: ROCK_RANKS_PER_NUMBER }, (_, step) => index * ROCK_RANKS_PER_NUMBER + step),
      }));
    case "wi-ice":
      return [2, 3, 4, 5, 6, 7].map((level) => ({ label: `WI${level}`, ranks: [level * 2, level * 2 + 1] }));
    case "mtb-descent":
      // S0 … S4 are V1 … V5; no source gives S5.
      return [0, 1, 2, 3, 4, 5].map((level) => ({ label: `S${level}`, ranks: [level + 1] }));
    case "cross-country":
    case "cycling":
      return FITNESS_LEVELS.map((label, index) => ({ label, ranks: [index + 1] }));
    case "sac-ski":
    case "sac-alpine":
      break;
  }
  const steps = ALPINE_TO_SAC.map(([, sac], index) => ({
    label: sac,
    ranks: [0, 1, 2].map((offset) => index * RANKS_PER_STEP + offset),
  }));
  return [...steps, { label: "EX", ranks: [EXTREME_RANK] }];
}
