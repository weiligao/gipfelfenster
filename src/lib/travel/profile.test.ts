import { describe, expect, it } from "vitest";
import { chooseOutbound, chooseReturn } from "./choose";
import { outboundProfile, returnProfile } from "./profile";
import { buildTimetable, type Connection } from "./timetable";

const HOME = 0;
const HUB = 1;
const TRAILHEAD = 2;
const NEAR_HOME = 3; // a 5-minute walk from HOME

const t = (clock: string): number => {
  const [h = 0, m = 0] = clock.split(":").map(Number);
  return h * 60 + m;
};

const leg = (trip: number, from: number, departure: string, to: number, arrival: string): Connection => ({
  from,
  to,
  departure: t(departure),
  arrival: t(arrival),
  trip,
});

const timetable = buildTimetable({
  stopCount: 4,
  connections: [
    // 04:30 reaches the hub early and waits for the 07:00 bus, like the 05:40 does.
    leg(0, HOME, "04:30", HUB, "05:00"),
    leg(1, HOME, "05:40", HUB, "06:10"),
    leg(2, HUB, "07:00", TRAILHEAD, "08:05"),
    // 06:30 from a stop near home reaches the hub in time for a later, direct bus.
    leg(3, NEAR_HOME, "06:30", HUB, "07:05"),
    leg(4, HUB, "07:10", TRAILHEAD, "08:10"),
    // Home again: two buses from the trailhead, one train from the hub.
    leg(5, TRAILHEAD, "14:00", HUB, "15:00"),
    leg(6, TRAILHEAD, "15:00", HUB, "16:05"),
    leg(7, HUB, "16:00", HOME, "16:30"),
    leg(8, HUB, "17:00", HOME, "17:30"),
  ],
  footpaths: [
    { from: HOME, to: NEAR_HOME, minutes: 5 },
    { from: NEAR_HOME, to: HOME, minutes: 5 },
  ],
});

describe("outboundProfile", () => {
  const profile = outboundProfile(timetable, HOME, { from: t("04:00"), to: t("12:00") }, [TRAILHEAD, HUB, HOME]);

  it("drops a departure that arrives no earlier than a later one", () => {
    // 04:30 and 05:40 both arrive at 08:05: only 05:40 is kept. Leaving at 06:25 to walk
    // to the stop near home arrives at 08:10.
    expect(profile.get(TRAILHEAD)).toEqual([
      { departure: t("05:40"), arrival: t("08:05") },
      { departure: t("06:25"), arrival: t("08:10") },
    ]);
  });

  it("leaves the origin itself out", () => {
    expect(profile.has(HOME)).toBe(false);
  });

  it("picks the later connection when it arrives within the tolerance", () => {
    // 05:40 arrives 5 minutes earlier but leaves 45 minutes sooner: 06:25 wins.
    expect(chooseOutbound(profile.get(TRAILHEAD) ?? [], t("04:00"))).toEqual({
      departure: t("06:25"),
      arrival: t("08:10"),
    });
  });

  it("keeps a much earlier arrival", () => {
    // Leaving from 05:00, 05:40 reaches the hub at 06:10, an hour before 06:25 (07:05).
    expect(chooseOutbound(profile.get(HUB) ?? [], t("05:00"))).toEqual({
      departure: t("05:40"),
      arrival: t("06:10"),
    });
  });

  it("respects the earliest departure", () => {
    expect(chooseOutbound(profile.get(HUB) ?? [], t("06:00"))).toEqual({
      departure: t("06:25"),
      arrival: t("07:05"),
    });
    expect(chooseOutbound(profile.get(HUB) ?? [], t("07:00"))).toBeNull();
  });
});

describe("returnProfile", () => {
  const profile = returnProfile(timetable, HOME, { from: t("10:00"), to: t("23:59") }, [TRAILHEAD]);

  it("lists the latest departure from the stop for each arrival home", () => {
    expect(profile.get(TRAILHEAD)).toEqual([
      { departure: t("14:00"), arrival: t("16:30") },
      { departure: t("15:00"), arrival: t("17:30") },
    ]);
  });

  it("picks a connection that gets home by the limit and counts later ones", () => {
    expect(chooseReturn(profile.get(TRAILHEAD) ?? [], t("13:30"), t("21:00"))).toEqual({
      journey: { departure: t("14:00"), arrival: t("16:30") },
      laterOptions: 1,
    });
    expect(chooseReturn(profile.get(TRAILHEAD) ?? [], t("14:30"), t("21:00"))).toEqual({
      journey: { departure: t("15:00"), arrival: t("17:30") },
      laterOptions: 0,
    });
    expect(chooseReturn(profile.get(TRAILHEAD) ?? [], t("14:30"), t("17:00"))).toBeNull();
  });
});
