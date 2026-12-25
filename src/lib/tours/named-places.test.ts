import { describe, expect, it } from "vitest";
import type { LinePoint } from "./line";
import { NamedPlaces, namedEnd, targetKind, waypointsAlong, type NamedPlace } from "./named-places";

/** A place `x` km east and `y` km north of a point near Andermatt. */
const at = (x: number, y = 0) => ({
  lon: 8.6 + x / (111.2 * Math.cos((46.6 * Math.PI) / 180)),
  lat: 46.6 + y / 111.2,
});
const place = (kind: NamedPlace["kind"], name: string, x: number, y: number, elevationM: number): NamedPlace => ({
  id: name,
  kind,
  name,
  position: at(x, y),
  elevationM,
});
/** 10 km to the east, over a top of 2000 m halfway. */
const line: LinePoint[] = [
  { ...at(0), elevationM: 1000 },
  { ...at(5), elevationM: 2000 },
  { ...at(10), elevationM: 1000 },
];
const top = { km: 5, position: at(5), elevationM: 2000 };
const waypoints = (...places: NamedPlace[]) =>
  waypointsAlong(line, [top], [at(0), at(10)], new NamedPlaces(places), (i) => `high-${i + 1}`).map(
    ({ externalId, kind, name, elevationM }) => [externalId, kind, name, elevationM],
  );

describe("waypointsAlong", () => {
  it("names a high point after the place there, at the route's own height", () => {
    expect(waypoints(place("summit", "Gipfel", 5, 0.15, 2040))).toEqual([["high-1", "summit", "Gipfel", 2000]]);
  });

  it("keeps the kilometer where the place is too far or much higher", () => {
    const high = [["high-1", "high-point", "5", 2000]];
    expect(waypoints(place("summit", "Fern", 5, 0.25, 2000))).toEqual(high);
    expect(waypoints(place("summit", "Darüber", 5, 0.15, 2100))).toEqual(high);
  });

  it("adds the passes and huts on the line, in its order, but no summit or stop next to it", () => {
    expect(
      waypoints(
        place("hut", "Hütte", 8, 0.03, 1400),
        place("pass", "Pass", 2, 0.03, 1400),
        place("hut", "Abseits", 3, 0.08, 1500),
        place("summit", "Gipfel", 3, 0.03, 1600),
        place("stop", "Halt", 7, 0, 1500),
      ),
    ).toEqual([
      ["place-Pass", "pass", "Pass", 1400],
      ["high-1", "high-point", "5", 2000],
      ["place-Hütte", "hut", "Hütte", 1400],
    ]);
  });

  it("has one waypoint where a pass and a hut lie together, or at the start", () => {
    expect(
      waypoints(
        place("hut", "Passwirt", 2, 0, 1400),
        place("pass", "Pass", 2.1, 0, 1420),
        place("hut", "Startwirt", 0.1, 0, 1000),
      ).map(([, , name]) => name),
    ).toEqual(["Pass", "5"]);
  });

  it("has a place once that is in the data twice", () => {
    const names = (x: number) =>
      waypoints(place("pass", "Pass", 2, 0, 1400), { ...place("pass", "Pass", x, 0, 1400), id: "2" }).map(
        ([, , name]) => name,
      );
    expect(names(2.5)).toEqual(["Pass", "5"]);
    expect(names(3.5)).toEqual(["Pass", "Pass", "5"]);
  });
});

describe("targetKind", () => {
  const target = { name: "Hohtürli / Dündepass", position: at(0), elevationM: 2700 };
  const kindOf = (...places: NamedPlace[]) => targetKind(target, new NamedPlaces(places));

  it("is that of the place with its name, before a nearer one", () => {
    expect(kindOf(place("pass", "Hohtürli", 0.4, 0, 2778), place("summit", "Gipfel", 0.01, 0, 2700))).toBe("pass");
  });

  it("is that of the nearest place as high, else a summit", () => {
    expect(kindOf(place("pass", "Joch", 0.09, 0, 2690))).toBe("pass");
    expect(kindOf(place("pass", "Joch", 0.15, 0, 2690))).toBe("summit");
    expect(kindOf(place("pass", "Joch", 0.09, 0, 2650))).toBe("summit");
  });
});

describe("namedEnd", () => {
  const end = { externalId: "1-start", name: "Start", elevationM: 1500, position: at(0) };
  const nameOf = (...places: NamedPlace[]) => namedEnd(end, new NamedPlaces(places)).name;

  it("takes a hut before a summit or pass, and those before a stop", () => {
    const [hut, pass, stop] = [
      place("hut", "Hütte", 0.09, 0, 1500),
      place("pass", "Pass", 0.05, 0, 1510),
      place("stop", "Halt", 0.01, 0, 1500),
    ];
    expect(nameOf(stop, pass, hut)).toBe("Hütte");
    expect(nameOf(stop, pass)).toBe("Pass");
    expect(nameOf(stop)).toBe("Halt");
  });

  it("stays as it is with nothing near", () => {
    expect(nameOf(place("stop", "Halt", 0.25, 0, 1500), place("hut", "Hütte", 0.15, 0, 1500))).toBe("Start");
  });
});
