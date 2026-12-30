import type { Locale } from "../i18n";

/**
 * An avalanche bulletin in the form the app stores and reads, whichever source it comes from
 * (SLF's CAAML is mapped to it in src/lib/sources/slf/caaml.ts): per warning region the danger
 * level and the avalanche problems with the elevations and aspects where they apply.
 */

/** The European danger scale: 1 low, 2 moderate, 3 considerable, 4 high, 5 very high. */
export type DangerLevel = 1 | 2 | 3 | 4 | 5;

/** SLF's finer step within a level: "3-" is minus, "3+" plus. */
type Subdivision = "minus" | "neutral" | "plus";

export const ASPECTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
type Aspect = (typeof ASPECTS)[number];

/**
 * An avalanche problem: where it lies (elevations and aspects) is the core zone, where the
 * level holds. Null bounds and empty aspects mean "all".
 */
export interface AvalancheProblem {
  /** The level of this problem; null when the bulletin doesn't give one per problem. */
  level: DangerLevel | null;
  lowerM: number | null;
  upperM: number | null;
  aspects: Aspect[];
}

/** A region's name by language. */
type RegionNames = Partial<Record<Locale, string>>;

export interface RegionBulletin {
  /** In German. */
  name: string;
  /** In the other languages, where it is another one. */
  names?: RegionNames;
  /** The highest level of the day, over its periods (on spring days the worse one counts). */
  level: DangerLevel;
  subdivision: Subdivision | null;
  problems: AvalancheProblem[];
}

/**
 * The danger at a point of a tour: its region's level, never lowered. The bulletin says in
 * which elevations and aspects the danger is greatest (the problems' core zones), but without
 * a route line it isn't known which of them a tour crosses, so the region's level counts at
 * every point.
 */
export interface PointDanger {
  /** The warning region's id, for its bulletin and link. */
  regionId: string;
  level: DangerLevel;
  subdivision: Subdivision | null;
}

/** One day's bulletin, as stored per day under a version (`avalanche_days`). */
export interface AvalancheDay {
  /** When the bulletin was published (ISO). */
  publishedAt: string;
  /** Warning region id (e.g. "2224") → its bulletin; regions without one are missing. */
  regions: Record<string, RegionBulletin>;
  /** Weather point (node id) → its warning region id. */
  nodeRegions: Record<string, string>;
}
