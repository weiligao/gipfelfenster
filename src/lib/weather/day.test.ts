import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "../activities";
import {
  packPointDay,
  pointDays,
  severity,
  unpackPointDay,
  withEarlierDays,
  type PointDay,
  type PointHours,
} from "./day";
import fixture from "./fixtures/forecast-2-points.json";

const WINDOW = ACTIVITY_PROFILES.skitouring.weather;
// Saved from Open-Meteo on 14 December 2026: Six Madun (2,928 m) and Gruebe (1,650 m), 12 to
// 19 December, hourly values of MeteoSwiss's models in the shape the weather run aggregates.
// Open-Meteo's saved hours have no rain of their own: all precipitation counts as rain.
// Its apparent temperature stands in for the wind chill; it has no lightning potential.
type SavedHours = Omit<PointHours, "rain" | "temperature" | "wind_chill" | "lightning_potential"> & {
  temperature_2m: (number | null)[];
  apparent_temperature: (number | null)[];
};
const { temperature_2m, apparent_temperature, ...saved } = (fixture[0] as unknown as { hourly: SavedHours }).hourly;
const savedSeries = {
  temperature: temperature_2m,
  wind_chill: apparent_temperature,
  lightning_potential: apparent_temperature.map(() => null),
  rain: saved.precipitation,
};
const summit: PointHours = { ...saved, ...savedSeries };

/** A day of constant hourly values, starting at midnight. */
function hoursOf(dates: string[], values: Partial<Record<keyof PointHours, number | null>>): PointHours {
  const time = dates.flatMap((date) =>
    Array.from({ length: 24 }, (_, h) => `${date}T${String(h).padStart(2, "0")}:00`),
  );
  const fill = (key: keyof PointHours, fallback: number) => time.map(() => values[key] ?? fallback);
  return {
    time,
    temperature: fill("temperature", -2),
    wind_chill: fill("wind_chill", -5),
    lightning_potential: fill("lightning_potential", 0),
    precipitation: fill("precipitation", 0),
    rain: fill("rain", 0),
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

  it("keeps the wettest hour, the strongest gust, the lowest wind chill and the warmest hour per half", () => {
    const hours = hoursOf(["2027-01-10"], {});
    hours.precipitation[9] = 0.4;
    hours.precipitation[10] = 0.25;
    hours.wind_gusts_10m[14] = 64.6;
    hours.wind_chill[15] = -18.4;
    hours.temperature[11] = 3.6;
    hours.temperature[13] = 0.4;
    // Outside the window: doesn't count.
    hours.precipitation[16] = 5;
    hours.wind_gusts_10m[7] = 100;
    hours.temperature[16] = 12;
    const day = pointDays(hours, WINDOW).get("2027-01-10");
    expect(day?.halves).toEqual([
      { code: 1, rainMmH: 0.4, gustKmh: 20, windChillC: -5, maxTempC: 4, maxLpi: 0 },
      { code: 1, rainMmH: 0, gustKmh: 65, windChillC: -18, maxTempC: 0, maxLpi: 0 },
    ]);
    expect(day?.snowDepthCm).toBe(50);
  });

  it("keeps the highest lightning potential per half, unknown where an hour lacks it", () => {
    const hours = hoursOf(["2027-07-10"], {});
    hours.lightning_potential[13] = 0.34;
    hours.lightning_potential[14] = 2.5;
    hours.lightning_potential[9] = null;
    const day = pointDays(hours, WINDOW).get("2027-07-10");
    expect(day?.halves.map((half) => half.maxLpi)).toEqual([null, 2.5]);
    // The stored form keeps it.
    expect(day && unpackPointDay(packPointDay(day))).toEqual(day);
  });

  it("rounds the lightning potential down, but keeps any at all", () => {
    const hours = hoursOf(["2027-07-10"], {});
    // Just below a likely thunderstorm: not shown as 1.
    hours.lightning_potential[9] = 0.96;
    // Tiny, but a risk.
    hours.lightning_potential[13] = 0.04;
    const day = pointDays(hours, WINDOW).get("2027-07-10");
    expect(day?.halves.map((half) => half.maxLpi)).toEqual([0.9, 0.1]);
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

  it("adds the rain of the 24 hours before the window, and of the 24 before those", () => {
    const hours = hoursOf(["2027-01-08", "2027-01-09", "2027-01-10"], { rain: 0.25, precipitation: 0.5 });
    // 2027-01-10 08:00 is hour 56. Rain in the window itself doesn't count, only the 24 hours before.
    hours.rain[56] = 9;
    // Hours 8 to 31 are the 24 before those: 1 mm more in one of them.
    hours.rain[20] = 1.25;
    const days = pointDays(hours, WINDOW);
    expect(days.get("2027-01-10")).toMatchObject({ rainBeforeMm: 6, rainEarlierMm: 7 });
    expect(days.get("2027-01-09")).toMatchObject({ rainBeforeMm: 7, rainEarlierMm: null });
    expect(days.get("2027-01-08")?.rainBeforeMm).toBeNull();
  });

  it("tells whether the 24 hours before the window stayed below freezing", () => {
    const hours = hoursOf(["2027-01-08", "2027-01-09", "2027-01-10"], { temperature: -5 });
    // 2027-01-10 08:00 is hour 56: the 24 hours before are 32 to 55. One hour at 0 °C thaws.
    hours.temperature[40] = 0;
    // In the window itself: doesn't count.
    hours.temperature[56] = 9;
    const days = pointDays(hours, WINDOW);
    expect(days.get("2027-01-10")?.iceDays).toEqual({ count: 0, complete: true });
    // The days before 2027-01-09 aren't counted yet: at least one.
    expect(days.get("2027-01-09")?.iceDays).toEqual({ count: 1, complete: false });
    expect(days.get("2027-01-08")?.iceDays).toBeNull();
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

  it("reads what rows stored before a value lack as unknown", () => {
    const day = pointDays(summit, WINDOW).get("2026-12-15");
    if (!day) {
      throw new Error("expected a day");
    }
    const packed = packPointDay(day);
    const withoutHeat = day.halves.map((half) => ({ ...half, maxTempC: null, maxLpi: null }));
    const withoutTemperatures = { ...day, iceDays: null };
    expect(unpackPointDay(packed.slice(0, 18))).toEqual(withoutTemperatures);
    expect(unpackPointDay(packed.slice(0, 14))).toEqual({ ...withoutTemperatures, halves: withoutHeat });
    expect(unpackPointDay(packed.slice(0, 11))).toEqual({
      ...withoutTemperatures,
      halves: withoutHeat,
      rainEarlierMm: null,
    });
    expect(unpackPointDay(packed.slice(0, 10))).toEqual({
      ...withoutTemperatures,
      halves: withoutHeat,
      rainBeforeMm: null,
      rainEarlierMm: null,
    });
  });

  it("reads a row stored with the averages, which are no longer used", () => {
    // Stored before the averages were dropped: 0.16 and 0 mm/h at 11 and 12, no warmest hours.
    const old = [1, 4, 20, -5, 1, 0, 65, -18, 50, 3, 12, 16, 0, 7];
    expect(unpackPointDay(old)).toEqual({
      halves: [
        { code: 1, rainMmH: 0.4, gustKmh: 20, windChillC: -5, maxTempC: null, maxLpi: null },
        { code: 1, rainMmH: 0, gustKmh: 65, windChillC: -18, maxTempC: null, maxLpi: null },
      ],
      snowDepthCm: 50,
      freshSnowCm: 3,
      rainBeforeMm: 1.2,
      rainEarlierMm: 0.7,
      iceDays: null,
    });
  });
});

describe("withEarlierDays", () => {
  const day = (values: Partial<PointDay>): PointDay => ({
    halves: [
      { code: 1, rainMmH: 0, gustKmh: 20, windChillC: -5, maxTempC: -2, maxLpi: 0 },
      { code: 1, rainMmH: 0, gustKmh: 20, windChillC: -5, maxTempC: -2, maxLpi: 0 },
    ],
    snowDepthCm: 50,
    freshSnowCm: null,
    rainBeforeMm: null,
    rainEarlierMm: null,
    iceDays: null,
    ...values,
  });

  it("keeps what the run computed", () => {
    const computed = day({ freshSnowCm: 3, rainBeforeMm: 2, rainEarlierMm: 4 });
    expect(withEarlierDays(computed, day({ freshSnowCm: 9, rainBeforeMm: 9, rainEarlierMm: 9 }), null)).toEqual(
      computed,
    );
  });

  it("takes today's values from the run before, where the forecast no longer reaches", () => {
    const previous = day({ freshSnowCm: 3, rainBeforeMm: 2, rainEarlierMm: 4, snowDepthCm: 10 });
    expect(withEarlierDays(day({}), previous, null)).toEqual(
      day({ freshSnowCm: 3, rainBeforeMm: 2, rainEarlierMm: 4 }),
    );
  });

  it("takes the earlier rain from the day before's rain before", () => {
    const today = day({ rainBeforeMm: 5 });
    expect(withEarlierDays(day({ rainBeforeMm: 1 }), null, today).rainEarlierMm).toBe(5);
  });

  it("takes today's ice days from the run before", () => {
    const previous = day({ iceDays: { count: 4, complete: true } });
    expect(withEarlierDays(day({}), previous, null).iceDays).toEqual({ count: 4, complete: true });
  });

  it.each([
    [
      { count: 3, complete: true },
      { count: 4, complete: true },
    ],
    [
      { count: 3, complete: false },
      { count: 4, complete: false },
    ],
    // Counted up to 7: a week of frost is known even where the days before aren't.
    [
      { count: 6, complete: false },
      { count: 7, complete: true },
    ],
    [
      { count: 7, complete: true },
      { count: 7, complete: true },
    ],
  ])("counts an ice day on from the day before's %o", (before, after) => {
    const frozen = day({ iceDays: { count: 1, complete: false } });
    expect(withEarlierDays(frozen, null, day({ iceDays: before })).iceDays).toEqual(after);
  });

  it("starts again at a thaw, and keeps an ice day open without the day before", () => {
    const thaw = day({ iceDays: { count: 0, complete: true } });
    expect(withEarlierDays(thaw, null, day({ iceDays: { count: 5, complete: true } })).iceDays).toEqual({
      count: 0,
      complete: true,
    });
    const frozen = day({ iceDays: { count: 1, complete: false } });
    expect(withEarlierDays(frozen, null, null).iceDays).toEqual({ count: 1, complete: false });
  });

  it("leaves unknown what nothing tells", () => {
    expect(withEarlierDays(day({}), null, null)).toEqual(day({}));
  });
});
