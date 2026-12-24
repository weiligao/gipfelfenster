import { describe, expect, it } from "vitest";
import { distanceKm } from "../geo";
import { fillElevations, samplesAlong, simplifyLine, type LinePoint } from "./line";

/** A vertex `km` north of 46.6° N, 8.6° E. */
const at = (km: number, elevationM: number | null, lon = 8.6): LinePoint => ({
  lon,
  lat: 46.6 + km / 111.195,
  elevationM,
});

describe("fillElevations", () => {
  it("fills a gap evenly between its neighbors, and an end from the nearest", () => {
    const line = [at(0, null), at(1, 1000), at(2, null), at(5, 1400), at(6, null)];
    expect(fillElevations(line).map((point) => Math.round(point.elevationM ?? -1))).toEqual([
      1000, 1000, 1100, 1400, 1400,
    ]);
  });

  it("leaves a line without elevations as it is", () => {
    const line = [at(0, null), at(1, null)];
    expect(fillElevations(line)).toEqual(line);
  });
});

describe("simplifyLine", () => {
  it("drops vertices within the tolerance and keeps the others", () => {
    // The second vertex is 1.5 m (0.00002°) off the straight to the third, which is 50 m off.
    const line = [at(0, 1000), at(1, 1100, 8.60052), at(2, 1200, 8.601), at(3, 1300)];
    expect(simplifyLine(line)).toEqual([line[0], line[2], line[3]]);
  });

  it("keeps the profile of a line that is straight on the map", () => {
    const line = [at(0, 1000), at(1, 1000), at(2, 2000), at(3, 1000)];
    expect(simplifyLine(line)).toEqual(line);
    const flat = line.map((point) => ({ ...point, elevationM: null }));
    expect(simplifyLine(flat)).toEqual([flat[0], flat[3]]);
  });

  it("keeps a loop, whose ends are the same place", () => {
    const line = [at(0, 1000), at(1, 1000), at(0, 1000)];
    expect(simplifyLine(line)).toEqual(line);
  });
});

describe("samplesAlong", () => {
  it("reads the line at every step from its start, and at its end", () => {
    const samples = samplesAlong([at(0, 1000), at(1.5, 1150), at(2.5, 1250)], 1);
    expect(samples.map((point) => Math.round(distanceKm(at(0, 0), point) * 10) / 10)).toEqual([0, 1, 2, 2.5]);
    expect(samples.map((point) => Math.round(point.elevationM ?? -1))).toEqual([1000, 1100, 1200, 1250]);
  });

  it("has no elevations where the line has none", () => {
    expect(samplesAlong([at(0, null), at(1.5, null)], 1).map((point) => point.elevationM)).toEqual([null, null, null]);
  });
});
