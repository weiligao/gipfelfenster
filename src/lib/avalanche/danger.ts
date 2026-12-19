import type { Aspect, AvalancheProblem, DangerLevel, RegionBulletin, Subdivision } from "./bulletin";

/**
 * The danger where a tour goes: a level holds in the core zone, the elevations and aspects
 * its problems name. Outside every problem's zone the bulletin says only that the danger is
 * lower, so the app shows "lower than" the region's level and rates it one level lower; it
 * never guesses a level.
 */

/**
 * A piece of terrain the tour crosses: an elevation range and the aspects of its slopes (empty
 * when unknown). For now one per tour, from its lowest to its highest point, with the route's
 * aspects; with a route line, its steep stretches.
 */
export interface Terrain {
  fromM: number;
  toM: number;
  aspects: readonly string[];
}

export interface PointDanger {
  /** The warning region's id, for its bulletin and link. */
  regionId: string;
  /** In the zone: the highest level of the problems there; outside: the region's level. */
  level: DangerLevel;
  /** SLF's subdivision, when `level` is the region's level. */
  subdivision: Subdivision | null;
  /** Whether the terrain lies in a problem's core zone (or the bulletin names no zone). */
  inZone: boolean;
  /** The level the rating uses: `level` in the zone, one lower outside it. */
  ratedLevel: DangerLevel;
}

function overlaps(problem: AvalancheProblem, terrain: Terrain): boolean {
  const high = problem.lowerM === null || terrain.toM >= problem.lowerM;
  const low = problem.upperM === null || terrain.fromM <= problem.upperM;
  const aspects =
    problem.aspects.length === 0 ||
    terrain.aspects.length === 0 ||
    problem.aspects.some((aspect: Aspect) => terrain.aspects.includes(aspect));
  return high && low && aspects;
}

export function dangerAt(regionId: string, bulletin: RegionBulletin, terrain: readonly Terrain[]): PointDanger {
  const matching = bulletin.problems.filter((problem) => terrain.some((piece) => overlaps(problem, piece)));
  const inZone = bulletin.problems.length === 0 || matching.length > 0;
  // In the zone, the highest of its problems' levels; outside it (or with no zone), the region's.
  const level =
    matching.length > 0
      ? (Math.max(...matching.map((problem) => problem.level ?? bulletin.level)) as DangerLevel)
      : bulletin.level;
  return {
    regionId,
    level,
    subdivision: level === bulletin.level ? bulletin.subdivision : null,
    inZone,
    ratedLevel: inZone ? level : (Math.max(1, level - 1) as DangerLevel),
  };
}
