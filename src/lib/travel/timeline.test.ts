import { describe, expect, it } from "vitest";
import { decodeTravelRow, encodeTravelRow } from "./rows";
import { clockTime, sbbLink } from "./sbb-link";
import { bestDay, planDay, travelMinutes } from "./timeline";

const out = [{ departure: 6 * 60, arrival: 8 * 60 }];
const home = [
  { departure: 14 * 60, arrival: 16 * 60 },
  { departure: 16 * 60, arrival: 18 * 60 },
  { departure: 19 * 60, arrival: 21 * 60 + 30 },
];
const limits = { earliestDeparture: 5 * 60, homeBy: 21 * 60 };

describe("planDay", () => {
  it("places start, summit and return, and finds the train home", () => {
    // Arrive 08:00, start 08:10; 5 h with 60 % up: summit 11:10, back 13:10.
    const day = planDay(out, home, { minutes: 300, ascentShare: 0.6 }, limits);
    expect(day).toEqual({
      outbound: out[0],
      start: 8 * 60 + 10,
      summit: 11 * 60 + 10,
      back: 13 * 60 + 10,
      home: { journey: home[0], laterOptions: 1 },
    });
    expect(day && travelMinutes(day)).toBe(240);
  });

  it("has no way home when the tour ends too late", () => {
    const day = planDay(out, home, { minutes: 600, ascentShare: 0.6 }, limits);
    expect(day?.home).toBeNull();
    expect(day && travelMinutes(day)).toBeNull();
  });

  it("works out only the way there without a duration", () => {
    const day = planDay(out, home, null, limits);
    expect(day?.start).toBe(8 * 60 + 10);
    expect(day?.home).toBeNull();
  });

  it("is null without a way there", () => {
    expect(planDay(out, home, null, { ...limits, earliestDeparture: 7 * 60 })).toBeNull();
  });
});

describe("bestDay", () => {
  it("prefers a day that gets home, then the earliest home", () => {
    const early = planDay(out, home, { minutes: 300, ascentShare: 0.5 }, limits);
    const late = planDay(out, home, { minutes: 400, ascentShare: 0.5 }, limits);
    const stranded = planDay(out, home, { minutes: 700, ascentShare: 0.5 }, limits);
    expect(bestDay([stranded, late, null, early])).toBe(early);
    expect(bestDay([stranded])).toBe(stranded);
    expect(bestDay([null])).toBeNull();
  });

  it("prefers the earlier arrival when neither day has a duration", () => {
    const sooner = planDay(out, home, null, limits);
    const later = planDay([{ departure: 7 * 60, arrival: 9 * 60 }], home, null, limits);
    expect(bestDay([later, sooner])).toBe(sooner);
  });
});

describe("travel rows", () => {
  it("encode and decode to the same journeys", () => {
    const row = new Map([
      ["8503000", out],
      ["8574200", home],
    ]);
    expect(decodeTravelRow(encodeTravelRow(row))).toEqual(row);
  });

  it("refuse a stop number that isn't numeric and an unknown format", () => {
    expect(() => encodeTravelRow(new Map([["ch:1:sloid:3000", out]]))).toThrow("not numeric");
    expect(() => decodeTravelRow(new Uint8Array([9, 0, 0, 0, 0]))).toThrow("format 9");
  });
});

describe("sbbLink", () => {
  it("builds SBB's deep link with stops, date and time", () => {
    const link = sbbLink(
      { id: "8503000", name: "Zürich HB" },
      { id: "8509068", name: "Davos Dorf" },
      "2027-01-16",
      6 * 60 + 5,
    );
    const url = new URL(link);
    expect(url.origin + url.pathname).toBe("https://www.sbb.ch/de");
    expect(JSON.parse(url.searchParams.get("stops") ?? "")).toEqual([
      { value: "8503000", type: "ID", label: "Zürich HB" },
      { value: "8509068", type: "ID", label: "Davos Dorf" },
    ]);
    expect(url.searchParams.get("date")).toBe('"2027-01-16"');
    expect(url.searchParams.get("time")).toBe('"06:05"');
  });

  it("wraps times past midnight", () => {
    expect(clockTime(24 * 60 + 20)).toBe("00:20");
  });
});
