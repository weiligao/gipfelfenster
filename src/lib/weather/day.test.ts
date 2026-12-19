import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import { packPointDay, pointDays, severity, unpackPointDay, type PointHours } from "./day";
import fixture from "./fixtures/forecast-2-points.json";

const WINDOW = ACTIVITY_PROFILES.skitouring.weather;
// Saved from Open-Meteo on 14 December 2026: Six Madun (2,928 m) and Gruebe (1,650 m), 12 to
// 19 December, hourly values of MeteoSwiss's models in the shape the weather run aggregates.
const summit = (fixture[0] as unknown as { hourly: PointHours }).hourly;

/** A day of constant hourly values, starting at midnight. */
function hoursOf(dates: string[], values: Partial<Record<keyof PointHours, number | null>>): PointHours {
  const time = dates.flatMap((date) =>
    Array.from({ length: 24 }, (_, h) => `${date}T${String(h).padStart(2, "0")}:00`),
  );
  const fill = (key: keyof PointHours, fallback: number) => time.map(() => values[key] ?? fallback);
  return {
    time,
    apparent_temperature: fill("apparent_temperature", -5),
    precipitation: fill("precipitation", 0),
    snowfall: fill("snowfall", 0),
    wind_gusts_10m: fill("wind_gusts_10m", 20),
    snow_depth: fill("snow_depth", 0.5),
    weather_code: fill("weather_code", 1),
  };
}

describe("pointDays", () => {
  it("has values for the days the forecast covers fully", () => {
    const days = pointDays(summit, WINDOW);
    expect([...days.keys()]).toEqual([
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
    ]);
    // The forecast ends at 13:00 on the 19th: no afternoon, so no day.
    expect(days.get("2026-12-19")).toBeNull();
    expect(days.get("2026-12-18")).not.toBeNull();
    // Fresh snow needs the 24 hours before 08:00: not there for the first day.
    expect(days.get("2026-12-12")?.freshSnowCm).toBeNull();
    expect(days.get("2026-12-14")?.freshSnowCm).toEqual(expect.any(Number));
  });

  it("keeps the wettest hour, the strongest gust and the lowest wind chill per half", () => {
    const hours = hoursOf(["2027-01-10"], {});
    hours.precipitation[9] = 0.4;
    hours.precipitation[10] = 0.25;
    hours.wind_gusts_10m[14] = 64.6;
    hours.apparent_temperature[15] = -18.4;
    // Outside the window: doesn't count.
    hours.precipitation[16] = 5;
    hours.wind_gusts_10m[7] = 100;
    const day = pointDays(hours, WINDOW).get("2027-01-10");
    expect(day?.halves).toEqual([
      { code: 1, rainMmH: 0.4, gustKmh: 20, windChillC: -5 },
      { code: 1, rainMmH: 0, gustKmh: 65, windChillC: -18 },
    ]);
    expect(day?.snowDepthCm).toBe(50);
  });

  it("rates steady drizzle by its hourly amount, however long it lasts", () => {
    const hours = hoursOf(["2027-01-10"], {});
    for (let hour = 12; hour < 16; hour++) {
      hours.precipitation[hour] = 0.3;
    }
    expect(pointDays(hours, WINDOW).get("2027-01-10")?.halves[1].rainMmH).toBe(0.3);
  });

  it("picks the most severe weather of a half", () => {
    const hours = hoursOf(["2027-01-10"], { weather_code: 3 });
    hours.weather_code[8] = 45; // fog
    hours.weather_code[9] = 71; // light snow
    hours.weather_code[13] = 95; // thunderstorm
    const day = pointDays(hours, WINDOW).get("2027-01-10");
    expect(day?.halves.map((half) => half.code)).toEqual([71, 95]);
  });

  it("adds the snowfall of the 24 hours before the window", () => {
    const hours = hoursOf(["2027-01-08", "2027-01-09", "2027-01-10"], { snowfall: 0.5 });
    // 2027-01-10 08:00 is hour 56; the 24 hours before are hours 32 to 55.
    const days = pointDays(hours, WINDOW);
    expect(days.get("2027-01-10")?.freshSnowCm).toBe(12);
    expect(days.get("2027-01-09")?.freshSnowCm).toBe(12);
    // 08:00 on the first day has only 8 hours before it.
    expect(days.get("2027-01-08")?.freshSnowCm).toBeNull();
  });

  it("adds the precipitation of the 24 hours before the window, for wet rock", () => {
    const hours = hoursOf(["2027-01-09", "2027-01-10"], { precipitation: 0.25 });
    // 2027-01-10 08:00 is hour 32. Rain in the window itself doesn't count, only the 24 hours before.
    hours.precipitation[32] = 9;
    const days = pointDays(hours, WINDOW);
    expect(days.get("2027-01-10")?.rainBeforeMm).toBe(6);
    expect(days.get("2027-01-09")?.rainBeforeMm).toBeNull();
  });

  it("has no day with a missing hour in the window", () => {
    const hours = hoursOf(["2027-01-10"], {});
    hours.wind_gusts_10m[11] = null;
    expect(pointDays(hours, WINDOW).get("2027-01-10")).toBeNull();
  });
});

describe("severity", () => {
  it("orders thunderstorm, precipitation, fog, cloud, clear", () => {
    expect([95, 61, 45, 3, 2, 0].map(severity)).toEqual([5, 4, 3, 2, 1, 0]);
  });
});

describe("packPointDay", () => {
  it("survives the stored form", () => {
    const day = pointDays(summit, WINDOW).get("2026-12-15");
    if (!day) {
      throw new Error("expected a day");
    }
    expect(unpackPointDay(packPointDay(day))).toEqual(day);
  });

  it("reads rows stored before the rain of the day before as unknown", () => {
    const day = pointDays(summit, WINDOW).get("2026-12-15");
    if (!day) {
      throw new Error("expected a day");
    }
    const packed = packPointDay(day);
    expect(unpackPointDay(packed.slice(0, 10))).toEqual({ ...day, rainBeforeMm: null });
  });
});
