import { describe, expect, it } from "vitest";
import { distanceKm } from "../geo";
import type { LinePoint } from "./line";
import { MAX_FORECAST_KM, routePoints } from "./route-points";

/** A place `km` north of 46.6° N, 8.6° E, climbing 100 m per kilometer. */
const at = (km: number): LinePoint => ({ lon: 8.6, lat: 46.6 + km / 111.195, elevationM: 1000 + km * 100 });

describe("routePoints", () => {
  it("adds none where the waypoints are close enough together", () => {
    expect(routePoints([at(0), at(5)], [at(0), at(5)], at(0))).toEqual([]);
  });

  it("adds the place farthest from the waypoints, with its distance and elevation", () => {
    const points = routePoints([at(0), at(10)], [at(0), at(10)], at(0));
    expect(points.map(({ km, elevationM }) => [km, Math.round(elevationM ?? 0)])).toEqual([[5, 1500]]);
  });

  it("leaves no place of a long route farther than the limit from a forecast", () => {
    const points = routePoints([at(0), at(40)], [at(0)], at(0));
    for (let km = 0; km <= 40; km += 0.5) {
      const nearest = Math.min(...[at(0), ...points.map((point) => point.position)].map((p) => distanceKm(p, at(km))));
      expect(nearest).toBeLessThanOrEqual(MAX_FORECAST_KM + 0.01);
    }
    expect(new Set(points.map(({ km }) => km)).size).toBe(points.length);
    expect(points.map(({ km }) => km)).toEqual(points.map(({ km }) => km).sort((a, b) => a - b));
  });

  it("adds none for the way back over the same ground", () => {
    expect(routePoints([at(0), at(10), at(0)], [at(0), at(10)], at(0)).map(({ km }) => km)).toEqual([5]);
  });

  it("counts from the start where the line is drawn from the far end", () => {
    // Waypoints at the start and 4 km on; the far end, at 12 km, has none.
    expect(routePoints([at(12), at(0)], [at(0), at(4)], at(0)).map(({ km }) => km)).toEqual(
      routePoints([at(0), at(12)], [at(0), at(4)], at(0)).map(({ km }) => km),
    );
  });

  it("has no elevations on a line without them", () => {
    const flat = [at(0), at(10)].map((point) => ({ ...point, elevationM: null }));
    expect(routePoints(flat, flat, at(0)).map((point) => point.elevationM)).toEqual([null]);
  });

  it("adds the highest place where it is well above every waypoint", () => {
    const over = [at(0), { ...at(2), elevationM: 1600 }, at(4)];
    const ends = [at(0), at(4)];
    expect(routePoints(over, ends, at(0)).map(({ km, elevationM }) => [km, elevationM])).toEqual([[2, 1600]]);
    // A summit at about its height has the forecast already.
    expect(routePoints(over, [...ends, { ...at(2), elevationM: 1580 }], at(0))).toEqual([]);
  });
});
