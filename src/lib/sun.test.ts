import { afterEach, describe, expect, it, vi } from "vitest";
import { sunsetMinutes } from "./sun";

const ANDERMATT = { lon: 8.68, lat: 46.63 };
const GENEVA = { lon: 6.14, lat: 46.2 };
const hm = (hours: number, minutes: number) => hours * 60 + minutes;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sunsetMinutes", () => {
  // Reference values from Open-Meteo (its archive gives standard time; summer time adds an hour).
  it.each([
    ["winter, Andermatt", "2026-12-14", ANDERMATT, hm(16, 37)],
    ["summer time, Andermatt", "2026-06-21", ANDERMATT, hm(21, 22)],
    ["summer time, Geneva", "2026-06-21", GENEVA, hm(21, 30)],
    ["the day before summer time", "2026-03-28", ANDERMATT, hm(18, 48)],
    ["the first day of summer time", "2026-03-29", ANDERMATT, hm(19, 49)],
  ])("%s", (_, date, position, expected) => {
    expect(Math.abs(sunsetMinutes(date, position) - expected)).toBeLessThanOrEqual(2);
  });

  it("moves by an hour when summer time starts", () => {
    // Summer time starts on 29 March 2026; sunset itself moves by about a minute a day.
    const before = sunsetMinutes("2026-03-28", ANDERMATT);
    const after = sunsetMinutes("2026-03-29", ANDERMATT);
    expect(after - before).toBeGreaterThanOrEqual(60);
    expect(after - before).toBeLessThanOrEqual(62);
  });

  it("works out the time zone once per date, as a search asks for thousands of places", () => {
    const formatter = vi.spyOn(Intl, "DateTimeFormat");
    for (let i = 0; i < 100; i += 1) {
      sunsetMinutes("2026-07-01", { lon: 7 + i / 100, lat: 46.5 });
    }
    expect(formatter).toHaveBeenCalledTimes(1);
  });
});
