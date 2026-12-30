import { describe, expect, it } from "vitest";
import { STOP_THERE_M } from "../tours/imported";
import { TRAVEL_SOURCE, WALK_SOURCE } from "../tours/sources";
import { type StopDistance, stopWalk } from "./to-stop";

const walks = (found: Partial<StopDistance> = {}) => ({
  distances: [{ placeId: 1, stopId: "a", distanceM: 1200, climb: { ascentM: 300, descentM: 20 }, ...found }],
  asOf: "2026-12-28T02:30:00.000Z",
});

describe("stopWalk", () => {
  it("has the climb in the direction one goes, stored from the place to the stop", () => {
    expect(stopWalk(walks(), 1, "a", "to-stop")).toMatchObject({
      value: { distanceM: 1200, climb: { ascentM: 300, descentM: 20 } },
      source: { name: WALK_SOURCE.name },
    });
    expect(stopWalk(walks(), 1, "a", "from-stop")?.value.climb).toEqual({ ascentM: 20, descentM: 300 });
  });

  it("credits the timetable for a straight line", () => {
    expect(stopWalk(walks({ climb: null }), 1, "a", "from-stop")).toMatchObject({
      value: { distanceM: 1200, climb: null },
      source: { name: TRAVEL_SOURCE.name },
    });
  });

  it("is null where the stop is right there, or nothing is known", () => {
    expect(stopWalk(walks({ distanceM: STOP_THERE_M }), 1, "a", "to-stop")).toBeNull();
    expect(stopWalk(walks({ distanceM: STOP_THERE_M + 1 }), 1, "a", "to-stop")).not.toBeNull();
    expect(stopWalk(walks(), 2, "a", "to-stop")).toBeNull();
    expect(stopWalk(null, 1, "a", "to-stop")).toBeNull();
  });
});
