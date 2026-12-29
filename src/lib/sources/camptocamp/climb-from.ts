import { distanceKm, type LonLat } from "../../geo";
import { isCountedFromElsewhere } from "../../tours/climb-from";
import type { ClimbOrigin, ImportedPlace } from "../../tours/imported";
import type { NamedPlaces } from "../../tours/named-places";
import { COMMON, fold } from "./direction";

/** The highest and lowest point and the ascent, as Camptocamp states them. */
export interface StatedClimb {
  topM: number | null | undefined;
  lowestM: number | null | undefined;
  ascentM: number | null | undefined;
}

/** A place this near to where the ascent has to begin fits it: many authors round. */
const toleranceOf = (ascentM: number) => Math.max(100, ascentM / 10);
/** A waypoint at the lowest point is about this high. */
const SAME_ELEVATION_M = 40;

/** Whether a place is about this high; false where either elevation isn't known. */
export const isAtElevation = (
  place: ImportedPlace | null | undefined,
  elevationM: number | null | undefined,
  within = SAME_ELEVATION_M,
): place is ImportedPlace =>
  typeof place?.elevationM === "number" &&
  typeof elevationM === "number" &&
  Math.abs(place.elevationM - elevationM) <= within;

/** The route's lowest point, where the ascent leads from there to the highest. */
export function climbStartM({ topM, lowestM, ascentM }: StatedClimb): number | null {
  return topM && lowestM && ascentM && Math.abs(topM - ascentM - lowestM) <= toleranceOf(ascentM) ? lowestM : null;
}

/**
 * Where the ascent is counted from: the route's lowest point where that fits, else the hut it starts from. `places` are
 * those Camptocamp links besides huts, `hut` the one hut it can start from (null when that isn't clear), `inText`
 * swisstopo's name for a place at the lowest point (`placeInText`). Null for an ascent that fits every start.
 */
export function climbOrigin(
  climb: StatedClimb,
  starts: readonly ImportedPlace[],
  { places, hut, inText }: { places: readonly ImportedPlace[]; hut: ImportedPlace | null; inText: string | null },
  withLift: boolean,
): ClimbOrigin | null {
  const { topM, ascentM } = climb;
  const lowestStart = Math.min(...starts.map(({ elevationM }) => elevationM ?? Infinity));
  if (!topM || !ascentM || lowestStart === Infinity || !isCountedFromElsewhere(ascentM, topM, lowestStart)) {
    return null;
  }
  const elevationM = climbStartM(climb);
  if (elevationM !== null) {
    const place = [hut, ...places].find((each) => isAtElevation(each, elevationM));
    return { elevationM, name: place?.name ?? inText, withLift };
  }
  // The route never goes below its lowest point: a hut there is another one.
  const isStart =
    isAtElevation(hut, topM - ascentM, toleranceOf(ascentM)) &&
    (hut.elevationM ?? 0) >= (climb.lowestM ?? 0) - SAME_ELEVATION_M;
  return { elevationM: isStart ? hut.elevationM : null, name: isStart ? hut.name : null, withLift };
}

/** «Hohtürli / Dündepass» has two; «First (Grindelwald)» and «Elm, Station» are told apart by what isn't the name. */
const ownNames = (name: string) =>
  name
    .replace(/\(.*?\)/g, "")
    .split("/")
    .map((part) => fold(part.split(",")[0] ?? ""));

/** How much longer the way over a place may be than straight from the start to the top. */
const DETOUR = 1.4;
const DETOUR_KM = 1.5;

/**
 * swisstopo's name for a place at `elevationM` between a start and the top, if the text names it too. Its elevation
 * alone isn't enough: often many places fit, and the Lämmerenhorn would start at Daubensee instead of the Gemmi.
 */
export function placeInText(
  text: string,
  elevationM: number,
  [start, top]: readonly [LonLat, LonLat],
  places: NamedPlaces,
): string | null {
  const words = ` ${fold(text)} `;
  const reach = distanceKm(start, top) * DETOUR + DETOUR_KM;
  const middle = { lon: (start.lon + top.lon) / 2, lat: (start.lat + top.lat) / 2 };
  const kinds = ["lift", "hut", "stop", "place"] as const;
  const [found] = places
    .near(middle, reach / 2, kinds)
    .map(({ place }) => place)
    .filter(
      ({ name, position, elevationM: at }) =>
        Math.abs(at - elevationM) <= SAME_ELEVATION_M &&
        distanceKm(start, position) + distanceKm(position, top) <= reach &&
        ownNames(name).some((own) => own.length > 3 && !COMMON.has(own) && words.includes(` ${own} `)),
    )
    .sort(
      (a, b) =>
        kinds.indexOf(a.kind) - kinds.indexOf(b.kind) ||
        Math.abs(a.elevationM - elevationM) - Math.abs(b.elevationM - elevationM),
    );
  return found?.name ?? null;
}
