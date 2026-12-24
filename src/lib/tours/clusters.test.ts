import { describe, expect, it } from "vitest";
import { boundsOf, clusterMarkers } from "./clusters";

const at = (id: number, lon: number, lat: number) => ({ id, position: { lon, lat } });
const ids = (clusters: ReturnType<typeof clusterMarkers<ReturnType<typeof at>>>) =>
  clusters.map((cluster) => cluster.markers.map((marker) => marker.id));

describe("clusterMarkers", () => {
  // About 7.7 km apart, and a third far away.
  const markers = [at(1, 8.0, 46.5), at(2, 8.1, 46.5), at(3, 9.5, 46.8)];

  it("groups markers that lie close at a zoom, and parts them further in", () => {
    // 0.1° is 36 px at zoom 8 and 146 px at zoom 10.
    expect(ids(clusterMarkers(markers, 8, 50))).toEqual([[1, 2], [3]]);
    expect(ids(clusterMarkers(markers, 10, 50))).toEqual([[1], [2], [3]]);
  });

  it("puts a group in the middle of its markers and a single one where it is", () => {
    const [group, single] = clusterMarkers(markers, 8, 50);
    expect(group?.position.lon).toBeCloseTo(8.05, 6);
    expect(single?.position).toEqual({ lon: 9.5, lat: 46.8 });
  });

  it("keeps markers at the same place together at any zoom", () => {
    expect(ids(clusterMarkers([at(1, 8, 46.5), at(2, 8, 46.5)], 22, 50))).toEqual([[1, 2]]);
  });

  it("leaves no two single markers closer than the radius, across grid cells too", () => {
    const row = Array.from({ length: 60 }, (_, i) => at(i, 7 + i * 0.03, 46.5));
    const clusters = clusterMarkers(row, 9, 50);
    const firsts = clusters.map((cluster) => (cluster.markers[0].position.lon / 360) * 512 * 2 ** 9);
    for (const [i, x] of firsts.entries()) {
      for (const other of firsts.slice(i + 1)) {
        expect(Math.abs(other - x)).toBeGreaterThanOrEqual(50);
      }
    }
    expect(clusters.flatMap((cluster) => cluster.markers)).toHaveLength(60);
  });
});

it("boundsOf boxes positions in", () => {
  expect(
    boundsOf([
      { lon: 8, lat: 46.9 },
      { lon: 7.2, lat: 46.1 },
      { lon: 7.9, lat: 47 },
    ]),
  ).toEqual([7.2, 46.1, 8, 47]);
});
