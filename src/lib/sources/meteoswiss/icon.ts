/**
 * MeteoSwiss's ICON-CH1/CH2 forecast as read by the extractor
 * (pipelines/weather/extract/extract.py): one line per place with each hour's raw values at
 * its grid cell. Turns them into the hourly values the weather run aggregates.
 */
import { z } from "zod";
import type { PointHours } from "../../weather/day";

const values = z.array(z.number().nullable());
const lineSchema = z.object({
  /** "YYYY-MM-DDTHH:00Z", consecutive hours. */
  time: z.array(z.string()),
  model: z.array(z.enum(["ch1", "ch2"])),
  /** The terrain height of the place's cell in each model, meters. */
  heightM: z.partialRecord(z.enum(["ch1", "ch2"]), z.number()),
  /** Kelvin. */
  T_2M: values,
  TD_2M: values,
  /** m/s. */
  U_10M: values,
  V_10M: values,
  /** The strongest gust of the hour before, m/s. */
  VMAX_10M: values,
  /** Snow depth, meters. */
  H_SNOW: values,
  /** Lightning potential index, J/kg. */
  LPI: values,
  /** Visibility, meters. */
  VIS: values,
  /** Total cloud cover, percent. */
  CLCT: values,
  /** In the hour before, mm. */
  precipitationMm: values,
  /** Snowfall in the hour before, mm of water. */
  snowfallMm: values,
});

export type IconHours = z.infer<typeof lineSchema>;

export function parseIconLine(line: string): IconHours {
  return lineSchema.parse(JSON.parse(line));
}

/** Temperature drop per meter of height, the standard atmosphere's (as Open-Meteo corrects it). */
const LAPSE_C_PER_M = 0.0065;
/**
 * cm of snow per mm of water: fresh snow is a tenth to a fifteenth as dense as water, settled snow
 * denser; this lies between. It only gives the fresh snow shown and how heavy a snowfall's icon
 * is; the snow depth rated is the model's own.
 */
const SNOW_CM_PER_MM = 0.7;
/**
 * From this lightning potential index a thunderstorm is likely. Not yet calibrated: verification
 * studies of COSMO used 0 to 50 J/kg, one of them 1; check against summer days.
 */
const THUNDERSTORM_LPI = 1;
const FOG_VISIBILITY_M = 1000;
/** Less than this is no precipitation. */
const WET_MM = 0.1;

const swissHour = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Zurich",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/** "2026-12-19T23:00Z" → "2026-12-20T00:00", Swiss time. */
export function swissTime(utc: string): string {
  const parts = Object.fromEntries(swissHour.formatToParts(new Date(utc)).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:00`;
}

/** Water vapor pressure at saturation, hPa (Magnus formula). */
const saturation = (celsius: number) => 6.112 * Math.exp((17.62 * celsius) / (243.12 + celsius));

/**
 * The apparent temperature in the shade (Steadman), from temperature, relative humidity and
 * wind at 10 m: what the app shows and rates as wind chill.
 */
export function apparentTemperature(celsius: number, humidityPercent: number, windMs: number): number {
  const vapor = (humidityPercent / 100) * 6.105 * Math.exp((17.27 * celsius) / (237.7 + celsius));
  return celsius + 0.33 * vapor - 0.7 * windMs - 4;
}

/**
 * A WMO weather code for the hour, as far as the model tells: thunderstorm (95), snow (71, 73,
 * 75) or rain (61, 63, 65) by intensity, fog (45: visibility under 1 km without precipitation),
 * else clear to overcast by cloud cover (0–3).
 */
export function weatherCode(hour: {
  lpi: number;
  precipitationMm: number;
  snowfallMm: number;
  visibilityM: number;
  cloudPercent: number;
}): number {
  if (hour.lpi >= THUNDERSTORM_LPI) {
    return 95;
  }
  if (hour.precipitationMm >= WET_MM) {
    if (hour.snowfallMm >= hour.precipitationMm / 2) {
      return byStep(hour.snowfallMm * SNOW_CM_PER_MM, [1, 3], [71, 73, 75]);
    }
    return byStep(hour.precipitationMm, [2.5, 7.6], [61, 63, 65]);
  }
  if (hour.visibilityM < FOG_VISIBILITY_M) {
    return 45;
  }
  return byStep(hour.cloudPercent, [20, 50, 80], [0, 1, 2, 3]);
}

/** `codes[i]` for the first step `value` is below, else the last code. */
function byStep(value: number, steps: readonly number[], codes: readonly number[]): number {
  const i = steps.findIndex((step) => value < step);
  return codes[i === -1 ? codes.length - 1 : i] ?? 0;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/**
 * A place's hours at its own elevation: the cell's temperature corrected for the difference
 * in height (summits often lie hundreds of meters above their cell), the rest as the cell has
 * it. Without an elevation, the cell's own temperature.
 */
export function pointHours(raw: IconHours, elevationM: number | null): PointHours {
  const hours: PointHours = {
    time: raw.time.map(swissTime),
    temperature: [],
    apparent_temperature: [],
    precipitation: [],
    rain: [],
    snowfall: [],
    wind_gusts_10m: [],
    snow_depth: [],
    weather_code: [],
  };
  raw.time.forEach((_, i) => {
    const model = raw.model[i] ?? "ch2";
    const t = raw.T_2M[i] ?? null;
    const td = raw.TD_2M[i] ?? null;
    const u = raw.U_10M[i] ?? null;
    const v = raw.V_10M[i] ?? null;
    const height = raw.heightM[model];
    let temperature: number | null = null;
    let chill: number | null = null;
    if (t !== null) {
      const cellC = t - 273.15;
      const celsius =
        elevationM === null || height === undefined ? cellC : cellC - LAPSE_C_PER_M * (elevationM - height);
      temperature = round1(celsius);
      if (td !== null && u !== null && v !== null) {
        const humidity = Math.min(100, (100 * saturation(td - 273.15)) / saturation(cellC));
        chill = round1(apparentTemperature(celsius, humidity, Math.hypot(u, v)));
      }
    }
    const precipitation = raw.precipitationMm[i] ?? null;
    const snowfall = raw.snowfallMm[i] ?? null;
    const gust = raw.VMAX_10M[i] ?? null;
    const lpi = raw.LPI[i] ?? null;
    const visibility = raw.VIS[i] ?? null;
    const cloud = raw.CLCT[i] ?? null;
    hours.temperature.push(temperature);
    hours.apparent_temperature.push(chill);
    hours.precipitation.push(precipitation === null ? null : round1(precipitation));
    // Rounding in the files can make the snowfall a little more than all precipitation.
    hours.rain.push(precipitation === null || snowfall === null ? null : round1(Math.max(0, precipitation - snowfall)));
    hours.snowfall.push(snowfall === null ? null : round1(snowfall * SNOW_CM_PER_MM));
    hours.wind_gusts_10m.push(gust === null ? null : round1(gust * 3.6));
    hours.snow_depth.push(raw.H_SNOW[i] ?? null);
    hours.weather_code.push(
      lpi === null || precipitation === null || snowfall === null || visibility === null || cloud === null
        ? null
        : weatherCode({
            lpi,
            precipitationMm: precipitation,
            snowfallMm: snowfall,
            visibilityM: visibility,
            cloudPercent: cloud,
          }),
    );
  });
  return hours;
}

/** The extractor's output for `points`, one line per point in the same order. */
export function iconForecast(ndjson: string, points: readonly { elevationM: number | null }[]): PointHours[] {
  const lines = ndjson.split("\n").filter((line) => line !== "");
  if (lines.length !== points.length) {
    throw new Error(`The extractor wrote ${lines.length} places for ${points.length}`);
  }
  return lines.map((line, i) => pointHours(parseIconLine(line), points[i]?.elevationM ?? null));
}
