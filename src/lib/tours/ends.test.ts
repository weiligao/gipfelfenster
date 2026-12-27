import { expect, it } from "vitest";
import { servesEnd, stopEnds } from "./ends";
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
  remote: hasStop ? null : { stopM: 1700, untimed: null },
});
const oneWay = (...accessPoints: End[]) => ({ routeType: "traverse" as const, oneWay: true, accessPoints });

it("counts a stop for a hut, summit or pass only when it is there, for other places within the import's limit", () => {
  expect((["hut", "summit", "pass"] as const).map((kind) => servesEnd(kind, 500))).toEqual([true, true, true]);
  expect((["hut", "summit", "pass"] as const).map((kind) => servesEnd(kind, 501))).toEqual([false, false, false]);
  expect([servesEnd("place", 1900), servesEnd(null, 1900)]).toEqual([true, true]);
});

it("says at how many ends a tour has a stop, whatever is there", () => {
  const [stop, hut] = [end("stop", true), end("hut", false)];
  expect(stopEnds(oneWay(stop, end("pass", true)))).toBe("both");
  expect(stopEnds(oneWay(stop, hut))).toBe("one");
  expect(stopEnds(oneWay(stop))).toBe("one");
  expect(stopEnds(oneWay(hut, end("place", false)))).toBe("none");
  expect(stopEnds(oneWay())).toBe("none");
});

it("needs only one stop for a round trip", () => {
  const roundTrip = (...accessPoints: End[]) => ({ ...oneWay(...accessPoints), routeType: "round-trip" as const });
  expect(stopEnds(roundTrip(end("stop", true)))).toBe("both");
  expect(stopEnds(roundTrip(end("place", false), end("stop", true)))).toBe("both");
  expect(stopEnds(roundTrip(end("place", false)))).toBe("none");
});
