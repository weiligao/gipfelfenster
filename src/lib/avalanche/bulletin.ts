/**
 * An avalanche bulletin in the form the app stores and reads, whichever source it comes from
 * (SLF's CAAML is mapped to it in src/lib/sources/slf/caaml.ts): per warning region the danger
 * level and the avalanche problems with the elevations and aspects where they apply.
 */

/** The European danger scale: 1 low, 2 moderate, 3 considerable, 4 high, 5 very high. */
export type DangerLevel = 1 | 2 | 3 | 4 | 5;

/** SLF's finer step within a level: "3-" is minus, "3+" plus. */
export type Subdivision = "minus" | "neutral" | "plus";

export const ASPECTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
export type Aspect = (typeof ASPECTS)[number];

export const PROBLEM_TYPES = [
  "new_snow",
  "wind_slab",
  "persistent_weak_layers",
  "wet_snow",
  "gliding_snow",
  "cornices",
  "no_distinct_avalanche_problem",
  "favourable_situation",
] as const;
/**
 * Where SLF names no problem, the kind of avalanches it describes: its forecast for the day after the
 * bulletin gives only "dry" and "wet" avalanches with a text, without elevations or aspects.
 */
export const GENERAL_PROBLEM_TYPES = ["dry_avalanches", "wet_avalanches"] as const;
type ProblemType = (typeof PROBLEM_TYPES)[number] | (typeof GENERAL_PROBLEM_TYPES)[number];

/** When in the day a level or problem holds: all day, or before or after the day warms up (spring). */
type Period = "all_day" | "earlier" | "later";

/**
 * An avalanche problem: where it lies (elevations and aspects) is the core zone, where the
 * level holds. Null bounds and empty aspects mean "all".
 */
export interface AvalancheProblem {
  type: ProblemType;
  /** The level of this problem; null when the bulletin doesn't give one per problem. */
  level: DangerLevel | null;
  period: Period;
  lowerM: number | null;
  upperM: number | null;
  aspects: Aspect[];
  /** The bulletin's description, an index into `AvalancheDay.texts`; null without one. */
  text: number | null;
}

export interface RegionBulletin {
  name: string;
  /** The highest level of the day, over its periods (on spring days the worse one counts). */
  level: DangerLevel;
  subdivision: Subdivision | null;
  problems: AvalancheProblem[];
}

/** One day's bulletin, as stored per day under a version (`avalanche_days`). */
export interface AvalancheDay {
  /** When the bulletin was published (ISO). */
  publishedAt: string;
  /** Warning region id (e.g. "2224") → its bulletin; regions without one are missing. */
  regions: Record<string, RegionBulletin>;
  /** Problem descriptions, each once: many regions share them. */
  texts: string[];
  /** Weather point (node id) → its warning region id. */
  nodeRegions: Record<string, string>;
}
