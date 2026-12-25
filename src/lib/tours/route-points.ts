import { distanceKm, type LonLat } from "../geo";
import { alongKm, samplesAlong, type LinePoint } from "./line";

/** No place of a route with a line is farther than this from a forecast, in a straight line. */
export const MAX_FORECAST_KM = 3;
/** The highest place of a line gets a forecast when it is this much above every waypoint, in meters. */
const MIN_ABOVE_WAYPOINTS_M = 50;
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
 * The places along `line` that need a forecast of their own: its highest one, if well above every
 * waypoint (a top without a name), then the place farthest from every waypoint, then the one farthest
 * from those and the first, until none is more than `MAX_FORECAST_KM` away. The way back over the same
 * ground adds none. In the order of the line, counted from the end nearer to `start`: sources draw some
 * lines from the far end.
 */
export function routePoints(
  line: readonly LinePoint[],
  waypoints: readonly (LonLat & { elevationM: number | null })[],
  start: LonLat,
): RoutePoint[] {
  const [first, last] = [line[0], line[line.length - 1]];
  if (!first || !last) {
    return [];
  }
  const forward = distanceKm(first, start) <= distanceKm(last, start);
  const way = forward ? line : [...line].reverse();
  const top = way.reduce((a, b) => ((b.elevationM ?? -Infinity) > (a.elevationM ?? -Infinity) ? b : a));
  const highest = Math.max(...waypoints.map((waypoint) => waypoint.elevationM ?? -Infinity));
  const chosen: { place: LinePoint; km: number }[] =
    top.elevationM !== null && top.elevationM >= highest + MIN_ABOVE_WAYPOINTS_M
      ? [{ place: top, km: Math.round(alongKm(way)[way.indexOf(top)] ?? 0) }]
      : [];
  const covered = [...waypoints, ...chosen.map(({ place }) => place)];
  const places = samplesAlong(way, STEP_KM).map((place, i) => ({
    place,
    km: Math.round(i * STEP_KM),
    toForecast: Math.min(...covered.map((waypoint) => distanceKm(waypoint, place))),
  }));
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
