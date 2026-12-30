import { afterEach, describe, expect, it, vi } from "vitest";
import { sunriseMinutes, sunsetMinutes } from "./sun";

const ANDERMATT = { lon: 8.68, lat: 46.63 };
const GENEVA = { lon: 6.14, lat: 46.2 };
const hm = (hours: number, minutes: number) => hours * 60 + minutes;

afterEach(() => {
  vi.restoreAllMocks();
});

// Reference values from PyEphem, for the sun's center at -0.833°; Open-Meteo has the same sunsets.
describe("sunriseMinutes and sunsetMinutes", () => {
  it.each([
    ["winter, Andermatt", "2026-12-14", ANDERMATT, hm(8, 2), hm(16, 38)],
    ["winter, Geneva", "2026-12-14", GENEVA, hm(8, 10), hm(16, 50)],
    ["summer time, Andermatt", "2026-06-21", ANDERMATT, hm(5, 32), hm(21, 22)],
    ["summer time, Geneva", "2026-06-21", GENEVA, hm(5, 44), hm(21, 31)],
    ["the day before summer time", "2026-03-28", ANDERMATT, hm(6, 13), hm(18, 49)],
    ["the first day of summer time", "2026-03-29", ANDERMATT, hm(7, 11), hm(19, 50)],
    ["the first day of standard time", "2026-10-25", ANDERMATT, hm(6, 57), hm(17, 21)],
  ])("%s", (_, date, position, sunrise, sunset) => {
    expect(Math.abs(sunriseMinutes(date, position) - sunrise)).toBeLessThanOrEqual(1);
    expect(Math.abs(sunsetMinutes(date, position) - sunset)).toBeLessThanOrEqual(1);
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
