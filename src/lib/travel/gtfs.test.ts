import { describe, expect, it } from "vitest";
import { NO_ALIGHTING, NO_BOARDING, activeServices, dayConnections, parseGtfsTime, serviceDays } from "./gtfs";
import { NO_BIKES } from "./bike";
import type { CompactFeed } from "./gtfs";

describe("parseGtfsTime", () => {
  it("reads hours past midnight as later minutes of the service day", () => {
    expect(parseGtfsTime("06:05:00")).toBe(365);
    expect(parseGtfsTime("25:30:00")).toBe(1530);
    expect(() => parseGtfsTime("soon")).toThrow("Not a GTFS time");
  });
});

describe("serviceDays", () => {
  it("starts with the day before, then counts the dates", () => {
    expect(serviceDays(new Date("2027-01-01T00:00:00Z"), 2)).toEqual(["20261231", "20270101", "20270102"]);
  });
});

describe("activeServices", () => {
  // Friday 15, Saturday 16, Sunday 17 January 2027.
  const days = ["20270115", "20270116", "20270117"];
  const weekdays = (...on: number[]) => Array.from({ length: 7 }, (_, i) => on.includes(i));

  it("combines weekdays, the validity range and the exceptions", () => {
    const masks = activeServices(
      [
        { serviceId: "daily", weekdays: weekdays(0, 1, 2, 3, 4, 5, 6), start: "20261213", end: "20271211" },
        { serviceId: "weekend", weekdays: weekdays(5, 6), start: "20261213", end: "20271211" },
        { serviceId: "ends", weekdays: weekdays(0, 1, 2, 3, 4, 5, 6), start: "20261213", end: "20270115" },
        { serviceId: "never", weekdays: weekdays(0), start: "20261213", end: "20271211" },
      ],
      [
        { serviceId: "weekend", date: "20270116", exception: 2 },
        { serviceId: "extra", date: "20270117", exception: 1 },
        { serviceId: "daily", date: "20280101", exception: 2 },
      ],
      days,
    );
    expect(Object.fromEntries(masks)).toEqual({ daily: 0b111, weekend: 0b100, ends: 0b001, extra: 0b100 });
  });
});

describe("dayConnections", () => {
  // Trip 0 runs on day 1 from 06:00; trip 1 on day 0 into the night (23:50 to 24:20);
  // trip 2 on day 1, repeated every 30 minutes from 08:00 to 09:00.
  const feed: CompactFeed = {
    stops: ["8500001", "8500002", "8500003"],
    tripDays: Uint32Array.from([0b10, 0b01, 0b10]),
    tripBikes: [Uint8Array.from([4, 2, NO_BIKES]), Uint8Array.from([4, NO_BIKES, NO_BIKES])],
    tripStart: Int32Array.from([0, 3, 5, 7]),
    callStop: Int32Array.from([0, 1, 2, 1, 2, 2, 0]),
    callArrival: Int32Array.from([360, 380, 400, 1430, 1460, 480, 490]),
    callDeparture: Int32Array.from([360, 382, 400, 1430, 1460, 480, 490]),
    callFlags: Uint8Array.from([0, NO_BOARDING, NO_ALIGHTING, 0, 0, 0, 0]),
    frequencies: new Map([[2, [{ start: 480, end: 540, headway: 30 }]]]),
  };

  it("turns each trip into connections between consecutive stops", () => {
    const connections = dayConnections(feed, 1);
    expect(connections.filter((c) => c.trip === 0)).toEqual([
      { from: 0, to: 1, departure: 360, arrival: 380, trip: 0, board: true, alight: true },
      { from: 1, to: 2, departure: 382, arrival: 400, trip: 0, board: false, alight: false },
    ]);
  });

  it("carries the part of last night's trips after midnight into the day", () => {
    // Trip 1 leaves stop 1 at 23:50 on day 0: before midnight, so nothing is left on day 1.
    expect(dayConnections(feed, 1).filter((c) => c.departure < 60)).toEqual([]);
    // Leaving at 24:10 instead, it is a 00:10 departure on day 1, arriving 00:20.
    const late: CompactFeed = { ...feed, callDeparture: Int32Array.from([360, 382, 400, 1450, 1460, 480, 490]) };
    expect(dayConnections(late, 1).filter((c) => c.departure < 60)).toEqual([
      { from: 1, to: 2, departure: 10, arrival: 20, trip: 1, board: true, alight: true },
    ]);
  });

  it("repeats frequency trips as separate trips", () => {
    const repeats = dayConnections(feed, 1).filter((c) => c.from === 2 && c.to === 0);
    expect(repeats.map((c) => [c.departure, c.arrival])).toEqual([
      [480, 490],
      [510, 520],
    ]);
    expect(new Set(repeats.map((c) => c.trip)).size).toBe(2);
  });

  it("with a bike, leaves out trips that take none and adds the notes of the others", () => {
    expect(dayConnections(feed, 1, true).map((c) => [c.trip, c.notes])).toEqual([
      [0, 4],
      [0, 4],
    ]);
    // Trip 1 of the night before, leaving at 24:10, has the notes of its own day.
    const late: CompactFeed = { ...feed, callDeparture: Int32Array.from([360, 382, 400, 1450, 1460, 480, 490]) };
    expect(dayConnections(late, 1, true).find((c) => c.departure === 10)?.notes).toBe(2);
  });

  it("leaves out trips that don't run on the day", () => {
    expect(dayConnections(feed, 2)).toEqual([]);
  });
});
