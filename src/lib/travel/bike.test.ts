import { expect, it } from "vitest";
import { BIKE_NOT_STATED, BIKE_RESERVATION, BIKE_SPACE_LIMITED, tripBikes } from "./bike";

const TRAIN = { agency: "11", type: "103" };
const TGV = { agency: "11", type: "101" };
const POSTBUS = { agency: "801", type: "700" };
const BUS = { agency: "849", type: "700" };

it.each([
  ["2 NF VN", TRAIN, null],
  ["VN", POSTBUS, null],
  ["VR WV", TRAIN, BIKE_RESERVATION],
  ["VS", TRAIN, BIKE_RESERVATION],
  ["2 PH VB VR VS", TRAIN, BIKE_RESERVATION | BIKE_SPACE_LIMITED],
  ["GR VB", TRAIN, BIKE_SPACE_LIMITED],
  ["NF VK", TRAIN, 0],
  ["NF", TRAIN, 0],
  ["", TGV, BIKE_NOT_STATED],
  ["NF", BUS, BIKE_NOT_STATED],
  ["NF", POSTBUS, BIKE_SPACE_LIMITED],
])("reads the codes %j of %o", (hints, route, expected) => {
  expect(tripBikes(hints, route)).toBe(expected);
});
