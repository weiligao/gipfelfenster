import { describe, expect, it } from "vitest";
import { orderAlongLine } from "./route-order";

/** About 111 m per 0.001° of latitude; the line runs north from (8, 46). */
const at = (north: number, east = 0) => ({ lon: 8 + east / 1000, lat: 46 + north / 1000 });
const line = (...norths: number[]) => norths.map((north) => at(north));
const place = (externalId: string, north: number, access = false, east = 0) => ({
  externalId,
  position: at(north, east),
  access,
});

describe("orderAlongLine", () => {
  it("orders a traverse from one access point over the summit to the other", () => {
    const places = [place("summit", 10), place("end", 20, true), place("start", 0, true)];
    expect(orderAlongLine(places, line(0, 5, 10, 15, 20))).toEqual(["start", "summit", "end"]);
  });

  it("counts a waypoint of an out-and-back line on the way up", () => {
    const places = [place("summit", 20), place("hut", 10), place("start", 0, true)];
    expect(orderAlongLine(places, line(0, 10, 20, 10, 0))).toEqual(["start", "hut", "summit"]);
  });

  it("reads a line drawn from the far end backwards", () => {
    const places = [place("start", 0, true), place("summit", 20)];
    expect(orderAlongLine(places, line(20, 10, 0))).toEqual(["start", "summit"]);
  });

  it("matches a hut a little off the line, and an access point where the line starts at the stop", () => {
    // 0.002° east is about 155 m; 0.012° about 930 m.
    const places = [place("hut", 10, false, 2), place("start", 0, true, 12), place("summit", 20)];
    expect(orderAlongLine(places, line(0, 10, 20))).toEqual(["start", "hut", "summit"]);
  });

  it("is null when a summit lies off the line, without a line, or with a single place", () => {
    expect(orderAlongLine([place("start", 0, true), place("summit", 20, false, 8)], line(0, 20))).toBeNull();
    expect(orderAlongLine([place("start", 0, true), place("summit", 20)], [at(0)])).toBeNull();
    expect(orderAlongLine([place("start", 0, true)], line(0, 20))).toBeNull();
  });
});
