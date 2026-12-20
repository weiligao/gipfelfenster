import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { windChill, iconForecast, parseIconLine, pointHours, swissTime, weatherCode, type IconHours } from "./icon";

// Saved on 19 December 2026 from the extractor: a summit at 3,203 m (its cells at 3,191 m in
// ICON-CH1 and 3,034 m in ICON-CH2) and an access point at 662 m, 128 hours from midnight.
const NDJSON = readFileSync(new URL("./fixtures/icon-2-places.ndjson", import.meta.url), "utf8");
const POINTS = [{ elevationM: 3203 }, { elevationM: 662 }];

/** One hour at a cell 1,000 m below the place: 0 °C, saturated, calm, dry and clear. */
function hourAt(values: Partial<Record<keyof IconHours, number | null>>, model: "ch1" | "ch2" = "ch2"): IconHours {
  const at = (key: keyof IconHours, fallback: number | null) => [key in values ? (values[key] ?? null) : fallback];
  return {
    time: ["2026-12-19T23:00Z"],
    model: [model],
    heightM: { ch1: 1500, ch2: 1000 },
    T_2M: at("T_2M", 273.15),
    TD_2M: at("TD_2M", 273.15),
    U_10M: at("U_10M", 0),
    V_10M: at("V_10M", 0),
    VMAX_10M: at("VMAX_10M", 10),
    H_SNOW: at("H_SNOW", 0.42),
    LPI: at("LPI", 0),
    VIS: at("VIS", 20000),
    CLCT: at("CLCT", 0),
    precipitationMm: at("precipitationMm", 0),
    snowfallMm: at("snowfallMm", 0),
  };
}

describe("swissTime", () => {
  it("turns UTC into Swiss time, in winter and in summer", () => {
    expect(swissTime("2026-12-19T23:00Z")).toBe("2026-12-20T00:00");
    expect(swissTime("2027-07-01T06:00Z")).toBe("2027-07-01T08:00");
  });
});

describe("windChill", () => {
  it("matches Environment Canada's wind chill table", () => {
    // Its table, rounded: −10 °C at 20 km/h feels like −18, −20 °C at 30 km/h like −33.
    expect(Math.round(windChill(-10, 20))).toBe(-18);
    expect(Math.round(windChill(-20, 30))).toBe(-33);
    expect(Math.round(windChill(-15, 60))).toBe(-30);
  });

  it("is the air's temperature in calm air, a little colder in light wind, never warmer", () => {
    expect(windChill(-15, 0)).toBe(-15);
    expect(windChill(-15, 2.5)).toBeCloseTo(-16.8, 1);
    expect(windChill(20, 20)).toBeLessThanOrEqual(20);
  });
});

describe("weatherCode", () => {
  const dry = { lpi: 0, precipitationMm: 0, snowfallMm: 0, visibilityM: 20000, cloudPercent: 0 };

  it("says thunderstorm from a lightning potential of 1 J/kg, before anything else", () => {
    expect(weatherCode({ ...dry, lpi: 1, precipitationMm: 5 })).toBe(95);
    expect(weatherCode({ ...dry, lpi: 0.9 })).toBe(0);
  });

  it("tells snow from rain and grades both by intensity", () => {
    expect(weatherCode({ ...dry, precipitationMm: 1, snowfallMm: 1 })).toBe(71);
    expect(weatherCode({ ...dry, precipitationMm: 5, snowfallMm: 5 })).toBe(75);
    expect(weatherCode({ ...dry, precipitationMm: 1, snowfallMm: 0.2 })).toBe(61);
    expect(weatherCode({ ...dry, precipitationMm: 8 })).toBe(65);
  });

  it("says fog only without precipitation", () => {
    expect(weatherCode({ ...dry, visibilityM: 300 })).toBe(45);
    expect(weatherCode({ ...dry, visibilityM: 300, precipitationMm: 0.5, snowfallMm: 0.5 })).toBe(71);
  });

  it("grades the sky by cloud cover", () => {
    expect([0, 30, 60, 100].map((cloudPercent) => weatherCode({ ...dry, cloudPercent }))).toEqual([0, 1, 2, 3]);
  });
});

describe("pointHours", () => {
  it("corrects the temperature from the cell's height to the place's", () => {
    const raw = hourAt({});
    expect(pointHours(raw, 2000).temperature).toEqual([-6.5]);
    expect(pointHours(raw, null).temperature).toEqual([0]);
    // 1,000 m above the cell: 6.5 °C colder; in calm air the wind chill is the air's.
    expect(pointHours(raw, 2000).wind_chill).toEqual([-6.5]);
    // Without an elevation, the cell's own.
    expect(pointHours(raw, null).wind_chill).toEqual([0]);
    // The height of the model the hour comes from.
    expect(pointHours(hourAt({}, "ch1"), 2000).wind_chill).toEqual([-3.2]);
  });

  it("converts units and keeps missing values missing", () => {
    const hours = pointHours(hourAt({ VMAX_10M: 10, snowfallMm: 2, precipitationMm: 2, U_10M: null }), 1000);
    expect(hours.time).toEqual(["2026-12-20T00:00"]);
    expect(hours.wind_gusts_10m).toEqual([36]);
    expect(hours.snowfall).toEqual([1.4]);
    expect(hours.precipitation).toEqual([2]);
    expect(hours.snow_depth).toEqual([0.42]);
    expect(hours.weather_code).toEqual([73]);
    // Without the wind no wind chill, but the temperature.
    expect(hours.wind_chill).toEqual([null]);
    expect(hours.temperature).toEqual([0]);
    // All of it fell as snow.
    expect(hours.rain).toEqual([0]);
  });

  it("counts as rain what didn't fall as snow, never less than none", () => {
    expect(pointHours(hourAt({ precipitationMm: 3, snowfallMm: 1 }), 1000).rain).toEqual([2]);
    // Rounding in the files can make the snowfall a little more than all precipitation.
    expect(pointHours(hourAt({ precipitationMm: 1, snowfallMm: 1.05 }), 1000).rain).toEqual([0]);
    expect(pointHours(hourAt({ precipitationMm: null }), 1000).rain).toEqual([null]);
  });
});

describe("iconForecast", () => {
  it("reads one place per line, in Swiss time from midnight", () => {
    const [summit, access] = iconForecast(NDJSON, POINTS);
    expect(summit?.time).toHaveLength(128);
    expect(summit?.time[0]).toBe("2026-12-19T00:00");
    expect(summit?.weather_code.every((code) => code !== null)).toBe(true);
    // The summit is colder than the access point 2,500 m lower, every hour.
    expect(summit?.wind_chill.every((chill, i) => (chill ?? 0) < (access?.wind_chill[i] ?? 0))).toBe(true);
  });

  it("refuses an answer with another number of places", () => {
    expect(() => iconForecast(NDJSON, [POINTS[0] ?? { elevationM: null }])).toThrow("wrote 2 places for 1");
  });

  it("refuses a line without the fields it needs", () => {
    expect(() => parseIconLine('{"time":[]}')).toThrow();
  });
});
