import { distanceKm, type LonLat } from "../geo";
import { samplesAlong, type LinePoint } from "./line";

/** No place of a route with a line is farther than this from a forecast, in a straight line. */
export const MAX_FORECAST_KM = 3;
/** How closely the line is searched. */
const STEP_KM = 0.5;

/** A place on a tour's line where the forecast is read besides its waypoints. */
export interface RoutePoint {
  /** Distance along the line from the tour's start, in whole kilometers. */
  km: number;
  position: LonLat;
  /** Null on a line without elevations. */
  elevationM: number | null;
}

/**
 * The places along `line` that need a forecast of their own: the one farthest from every
 * waypoint, then the one farthest from those and the first, until none is more than
 * `MAX_FORECAST_KM` away. The way back over the same ground adds none. In the order of the
 * line, counted from the end nearer to `start`: sources draw some lines from the far end.
 */
export function routePoints(line: readonly LinePoint[], waypoints: readonly LonLat[], start: LonLat): RoutePoint[] {
  const [first, last] = [line[0], line[line.length - 1]];
  if (!first || !last) {
    return [];
  }
  const forward = distanceKm(first, start) <= distanceKm(last, start);
  const places = samplesAlong(forward ? line : [...line].reverse(), STEP_KM).map((place, i) => ({
    place,
    km: Math.round(i * STEP_KM),
    toForecast: Math.min(...waypoints.map((waypoint) => distanceKm(waypoint, place))),
  }));
  const chosen: typeof places = [];
  for (;;) {
    const farthest = places.reduce((a, b) => (b.toForecast > a.toForecast ? b : a));
    if (farthest.toForecast <= MAX_FORECAST_KM) {
      break;
    }
    chosen.push(farthest);
    for (const other of places) {
      other.toForecast = Math.min(other.toForecast, distanceKm(farthest.place, other.place));
    }
  }
  return chosen
    .sort((a, b) => a.km - b.km)
    .map(({ km, place: { lon, lat, elevationM } }) => ({ km, position: { lon, lat }, elevationM }));
}
