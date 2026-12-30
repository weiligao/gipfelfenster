import type { DangerLevel, RegionBulletin } from "./bulletin";
import type { RegionShape } from "./regions";

/** The avalanche danger as areas on the map: every warning region with the day's level. */

/** The colors of the European danger scale, by level; the darkest for level 5, which has a pattern there. */
export const DANGER_COLORS: Record<DangerLevel, string> = {
  1: "#ccff66",
  2: "#ffff00",
  3: "#ff9900",
  4: "#ff0000",
  5: "#5c0000",
};
/** A region without a level, never left out: an empty place would look like no danger. */
export const NOT_RATED_COLOR = "#808080";

/** A warning region on the map, its level null where SLF rates none. */
export interface DangerArea extends Pick<RegionShape, "rings"> {
  level: DangerLevel | null;
  subdivision: RegionBulletin["subdivision"];
}

/** The outlines as stored: 4 decimals are about 10 m, finer than the borders are meant. */
export function roundShapes(shapes: readonly RegionShape[]): RegionShape[] {
  const round = (degrees: number) => Math.round(degrees * 1e4) / 1e4;
  return shapes.map(({ id, rings }) => ({
    id,
    rings: rings.map((ring) => ring.map(([lon, lat]) => [round(lon), round(lat)] as const)),
  }));
}

export function dangerAreas(
  shapes: readonly RegionShape[],
  regions: Readonly<Record<string, RegionBulletin>>,
): DangerArea[] {
  return shapes.map(({ id, rings }) => ({
    rings,
    level: regions[id]?.level ?? null,
    subdivision: regions[id]?.subdivision ?? null,
  }));
}

/** Where the browser gets a day's areas from. */
export const dangerMapPath = (version: number, day: string) => `/api/avalanche-maps/${version}/${day}`;
