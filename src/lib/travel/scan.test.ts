import { describe, expect, it } from "vitest";
import { UNREACHABLE, earliestArrivals, latestDepartures } from "./scan";
import { buildTimetable, type Connection } from "./timetable";

const HOME = 0;
const HUB = 1;
const TRAILHEAD = 2;
const BUS_STOP = 3; // a 3-minute walk from HUB
const OTHER = 4;

const t = (clock: string): number => {
  const [h = 0, m = 0] = clock.split(":").map(Number);
  return h * 60 + m;
};

/** One trip calling at the given stops and times. */
function ride(trip: number, ...calls: [number, string][]): Connection[] {
  const connections: Connection[] = [];
  calls.reduce(([from, departure], [to, arrival]) => {
    connections.push({ from, to, departure: t(departure), arrival: t(arrival), trip });
    return [to, arrival];
  });
  return connections;
}

function network(extra: Connection[] = []) {
  return buildTimetable({
    stopCount: 5,
    connections: [
      // A train that runs on from the hub to the trailhead: no change needed.
      ...ride(0, [HOME, "06:00"], [HUB, "06:30"], [TRAILHEAD, "07:30"]),
      // Leaves the hub one minute after the train arrives: too short a change.
      ...ride(1, [HUB, "06:31"], [OTHER, "06:50"]),
      // A bus from the stop a short walk from the hub: faster to the trailhead.
      ...ride(2, [BUS_STOP, "06:40"], [TRAILHEAD, "07:10"]),
      ...extra,
    ],
    footpaths: [
      { from: HUB, to: BUS_STOP, minutes: 3 },
      { from: BUS_STOP, to: HUB, minutes: 3 },
    ],
  });
}

describe("earliestArrivals", () => {
  it("stays on a trip without a change and walks to a faster bus", () => {
    const arrival = earliestArrivals(network(), [{ stop: HOME, time: t("06:00") }]);
    expect(arrival[HOME]).toBe(t("06:00"));
    expect(arrival[HUB]).toBe(t("06:30"));
    expect(arrival[BUS_STOP]).toBe(t("06:33"));
    expect(arrival[TRAILHEAD]).toBe(t("07:10"));
  });

  it("needs the stop's change time between two vehicles", () => {
    const arrival = earliestArrivals(network(), [{ stop: HOME, time: t("06:00") }]);
    expect(arrival[OTHER]).toBe(UNREACHABLE);
  });

  it("reaches nothing when leaving after the last departure", () => {
    const arrival = earliestArrivals(network(), [{ stop: HOME, time: t("06:01") }]);
    expect(arrival[TRAILHEAD]).toBe(UNREACHABLE);
  });

  it("respects stops where passengers may not board or get off", () => {
    const tt = buildTimetable({
      stopCount: 3,
      connections: [
        { from: 0, to: 1, departure: 600, arrival: 610, trip: 0, alight: false },
        { from: 1, to: 2, departure: 610, arrival: 620, trip: 0 },
        { from: 1, to: 2, departure: 700, arrival: 710, trip: 1, board: false },
      ],
    });
    const arrival = earliestArrivals(tt, [{ stop: 0, time: 600 }]);
    expect(arrival[1]).toBe(UNREACHABLE);
    expect(arrival[2]).toBe(620);
    expect(earliestArrivals(tt, [{ stop: 1, time: 650 }])[2]).toBe(UNREACHABLE);
  });

  it("uses a stop's own change time when the feed gives one", () => {
    const tt = buildTimetable({
      stopCount: 3,
      connections: [...ride(0, [0, "06:00"], [1, "06:10"]), ...ride(1, [1, "06:15"], [2, "06:30"])],
      changeMinutes: new Map([[1, 6]]),
    });
    expect(earliestArrivals(tt, [{ stop: 0, time: t("06:00") }])[2]).toBe(UNREACHABLE);
  });
});

describe("latestDepartures", () => {
  it("mirrors the forward scan: walks, stays on the trip and needs the change time", () => {
    const tt = buildTimetable({
      stopCount: 5,
      connections: [
        ...ride(0, [TRAILHEAD, "16:00"], [BUS_STOP, "16:30"]),
        ...ride(1, [HUB, "16:40"], [HOME, "17:10"]),
        ...ride(2, [OTHER, "16:00"], [HUB, "16:39"]),
        ...ride(3, [TRAILHEAD, "15:00"], [HUB, "15:30"], [HOME, "16:00"]),
      ],
      footpaths: [{ from: BUS_STOP, to: HUB, minutes: 3 }],
    });
    const leave = latestDepartures(tt, [{ stop: HOME, time: t("17:10") }]);
    expect(leave[HOME]).toBe(t("17:10"));
    expect(leave[HUB]).toBe(t("16:40"));
    expect(leave[BUS_STOP]).toBe(t("16:37"));
    expect(leave[TRAILHEAD]).toBe(t("16:00"));
    // One minute is too short a change at the hub.
    expect(leave[OTHER]).toBe(-UNREACHABLE);
    // With an earlier deadline, only the direct train is left.
    expect(latestDepartures(tt, [{ stop: HOME, time: t("16:30") }])[TRAILHEAD]).toBe(t("15:00"));
  });

  it("keeps a trip's order when several of its connections fall in the same minute", () => {
    // Stops a few hundred meters apart: departure and arrival share the minute.
    const tt = buildTimetable({
      stopCount: 5,
      connections: ride(0, [OTHER, "16:00"], [BUS_STOP, "16:00"], [HUB, "16:00"], [HOME, "16:30"]),
    });
    // Getting off at the hub, the middle stop: boarding at the first stop still makes it.
    expect(latestDepartures(tt, [{ stop: HUB, time: t("16:00") }])[OTHER]).toBe(t("16:00"));
  });
});
