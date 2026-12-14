import { describe, expect, it } from "vitest";
import { weatherPlaces } from "./points";

describe("weatherPlaces", () => {
  it("asks once for places within the same 1 km and 50 m", () => {
    const places = weatherPlaces([
      { id: 1, lon: 8.6701, lat: 46.6621, elevationM: 2043 },
      // 300 m away, 20 m higher: the same place.
      { id: 2, lon: 8.6712, lat: 46.6598, elevationM: 2061 },
      // Same spot, much higher (a summit above the pass): another place.
      { id: 3, lon: 8.6701, lat: 46.6621, elevationM: 2400 },
      { id: 4, lon: 7.4854, lat: 46.516, elevationM: null },
    ]);
    expect(places).toEqual([
      { point: { lat: 46.66, lon: 8.67, elevationM: 2050 }, nodeIds: [1, 2] },
      { point: { lat: 46.66, lon: 8.67, elevationM: 2400 }, nodeIds: [3] },
      { point: { lat: 46.52, lon: 7.49, elevationM: null }, nodeIds: [4] },
    ]);
  });
});
