/**
 * Open-Meteo's forecast API, with MeteoSwiss's ICON-CH models (`meteoswiss_icon_seamless`:
 * ICON-CH1 for about the first 33 hours, ICON-CH2 up to about five days). Builds the request
 * and reads the hourly values of one or more points. Times are in Swiss local time.
 */
import { z } from "zod";

export const FORECAST_API = "https://api.open-meteo.com/v1/forecast";
const MODEL = "meteoswiss_icon_seamless";
const HOURLY = [
  "apparent_temperature",
  "precipitation",
  "snowfall",
  "wind_gusts_10m",
  "snow_depth",
  "weather_code",
] as const;
/** Days before today, for the fresh snow of the last 48 hours. */
const PAST_DAYS = 2;
/** The model reaches into the fifth day; days it doesn't cover fully get no forecast. */
const FORECAST_DAYS = 6;

export interface ForecastPoint {
  lat: number;
  lon: number;
  /** Meters; Open-Meteo corrects temperature to it. Null: its own elevation model decides. */
  elevationM: number | null;
}

/** The query for some points, all with an elevation or all without. */
export function forecastQuery(points: readonly ForecastPoint[]): URLSearchParams {
  const query = new URLSearchParams({
    latitude: points.map((point) => point.lat).join(","),
    longitude: points.map((point) => point.lon).join(","),
    hourly: HOURLY.join(","),
    models: MODEL,
    timezone: "Europe/Zurich",
    past_days: String(PAST_DAYS),
    forecast_days: String(FORECAST_DAYS),
  });
  if (points.every((point) => point.elevationM !== null)) {
    query.set("elevation", points.map((point) => point.elevationM).join(","));
  }
  return query;
}

const values = z.array(z.number().nullable());
const pointSchema = z.object({
  hourly: z.object({
    time: z.array(z.string()),
    apparent_temperature: values,
    precipitation: values,
    snowfall: values,
    wind_gusts_10m: values,
    snow_depth: values,
    weather_code: values,
  }),
});

/** One point's hourly forecast; `time` is "YYYY-MM-DDTHH:00" Swiss time. */
export type PointHours = z.infer<typeof pointSchema>["hourly"];

/** The response for `count` points: Open-Meteo answers one point with an object, several with a list. */
export function parseForecast(body: unknown, count: number): PointHours[] {
  const list = z.array(pointSchema).parse(Array.isArray(body) ? body : [body]);
  if (list.length !== count) {
    throw new Error(`Open-Meteo answered ${list.length} points for ${count}`);
  }
  return list.map((point) => point.hourly);
}
