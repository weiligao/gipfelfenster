import { expect, it } from "vitest";
import { isOnTheWay, stopEnds } from "./ends";
import { journeyEnds } from "./journey-ends";
import type { Tour } from "./loaded";
import type { PointKind } from "./waypoint-kinds";

type End = Tour["accessPoints"][number];

const end = (kind: PointKind | null, hasStop: boolean): End => ({
  id: 1,
  name: "Ende",
  elevationM: 2000,
  position: { lon: 8, lat: 47 },
  forecastPage: null,
  stops: hasStop ? [{ id: "8500000", name: "Haltestelle" }] : [],
  kind,
  stopIsThere: hasStop,
  remote: hasStop ? null : { untimed: null },
});
const oneWay = (...accessPoints: End[]) => ({
  routeType: "traverse" as const,
  oneWay: true,
  waypointOrder: null,
  accessPoints,
});

it("goes on from a hut, summit or pass without a stop right there, from nowhere else", () => {
  const at = (kind: PointKind | null, stopIsThere: boolean) => isOnTheWay({ kind, stopIsThere });
  expect((["hut", "summit", "pass"] as const).map((kind) => at(kind, false))).toEqual([true, true, true]);
  expect((["hut", "summit", "pass"] as const).map((kind) => at(kind, true))).toEqual([false, false, false]);
  expect([at("place", false), at(null, false)]).toEqual([false, false]);
});

it("says at how many ends a tour has a stop, whatever is there", () => {
  const [stop, hut] = [end("stop", true), end("hut", false)];
  expect(stopEnds(oneWay(stop, end("pass", true)))).toBe("both");
  expect(stopEnds(oneWay(stop, hut))).toBe("one");
  expect(stopEnds(oneWay(stop))).toBe("one");
  expect(stopEnds(oneWay(hut, end("place", false)))).toBe("none");
  expect(stopEnds(oneWay())).toBe("none");
});

it("asks for a stop at a traverse's own ends, not at the places it passes", () => {
  const [stop, hut] = [end("stop", true), end("hut", false)];
  const eitherWay = (...accessPoints: End[]) => ({
    ...oneWay(...accessPoints),
    oneWay: false,
    waypointOrder: [1, 2, 3],
  });
  expect(stopEnds(eitherWay(stop, stop, hut))).toBe("one");
  expect(stopEnds(eitherWay(hut, stop, hut))).toBe("none");
  expect(stopEnds(eitherWay(stop, hut, stop))).toBe("both");
  expect(journeyEnds(eitherWay(stop, hut, stop))).toEqual([stop, stop]);
  // Any two can be the ends where the order isn't known.
  expect(stopEnds({ ...eitherWay(stop, stop, hut), waypointOrder: null })).toBe("both");
});

it("needs only one stop for a round trip", () => {
  const roundTrip = (...accessPoints: End[]) => ({ ...oneWay(...accessPoints), routeType: "round-trip" as const });
  expect(stopEnds(roundTrip(end("stop", true)))).toBe("both");
  expect(stopEnds(roundTrip(end("place", false), end("stop", true)))).toBe("both");
  expect(stopEnds(roundTrip(end("place", false)))).toBe("none");
});
