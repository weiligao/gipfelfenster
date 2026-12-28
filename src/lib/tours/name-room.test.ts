import { expect, it } from "vitest";
import { waypointLabels } from "./name-room";
import type { TourGeometry } from "./summary";

type Waypoint = TourGeometry["waypoints"][number];

const at = (
  name: string,
  lon: number,
  end: Waypoint["end"] = null,
  kind: Waypoint["kind"] = "access-point",
): Waypoint => ({ name, end, kind, elevationM: null, position: { lon, lat: 46.5 } });
const ends = { start: "Start", end: "Ende", both: "Start / Ende" };
const labels = (waypoints: Waypoint[], zoom: number, numbers: number[] = []) =>
  waypointLabels(waypoints, { zoom, ends, numbers: numbers.map((lon) => ({ lon, lat: 46.5 })) }).map(
    ({ end, name }) => [end, name],
  );

// At zoom 12, 0.01 degrees are 58 pixels.
const TOUR = [at("Realp", 8.5, "start"), at("Lochberg", 8.52), at("Gletschhorn", 8.53, null, "summit")];

it("names every waypoint that has room, and more of them on zooming in", () => {
  expect(labels(TOUR, 12)).toEqual([
    ["start", "Realp"],
    [null, "Gletschhorn"],
  ]);
  expect(labels(TOUR, 14)).toEqual([
    ["start", "Realp"],
    [null, "Lochberg"],
    [null, "Gletschhorn"],
  ]);
});

it("always has the start and the end, also where their names have no room", () => {
  expect(labels([at("Andermatt", 8.5, "start"), at("Hospental", 8.505, "end")], 12)).toEqual([
    ["start", null],
    ["end", null],
  ]);
});

it("leaves the routes' numbers free", () => {
  // Level with the label above the waypoint.
  const waypoint = at("Lochberg", 8.52);
  const number = { lon: 8.52, lat: 46.5025 };
  expect(waypointLabels([waypoint], { zoom: 12, ends, numbers: [number] })).toEqual([]);
  expect(labels([waypoint], 12, [8.6])).toEqual([[null, "Lochberg"]]);
});

it("doesn't repeat an end without a name of its own", () => {
  expect(labels([at("Start", 8.5, "both")], 12)).toEqual([["both", null]]);
});
