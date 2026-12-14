import "server-only";
import {
  FORECAST_API,
  forecastQuery,
  parseForecast,
  type ForecastPoint,
  type PointHours,
} from "@/lib/sources/open-meteo/forecast";
import { parseRetryAfter } from "@/server/sources/camptocamp/client";

/**
 * Open-Meteo forecast client for the weather pipeline (GitHub Actions only, never the app).
 * Open-Meteo's free, non-commercial tier counts every point as a call and allows 600 a
 * minute, 5,000 an hour and 10,000 a day; requests of `BATCH` points go one at a time with a
 * pause that keeps a run at about 500 points a minute.
 */

/** Points per request: keeps the URL well under common length limits. */
export const BATCH = 50;
const TIMEOUT_MS = 60_000;
const ATTEMPTS = 3;
const BACKOFF_MS = [60_000, 120_000];
const MAX_RETRY_AFTER_MS = 10 * 60_000;
const USER_AGENT = "Gipfelfenster weather pipeline (+https://github.com/weiligao/gipfelfenster)";

export interface OpenMeteoClient {
  /** Hourly forecasts of up to `BATCH` points, all with an elevation or all without, in order. */
  forecast(points: readonly ForecastPoint[]): Promise<PointHours[]>;
}

interface ClientOptions {
  fetch?: typeof fetch;
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createOpenMeteoClient({
  fetch: fetchFn = fetch,
  delayMs = 6000,
  sleep = wait,
}: ClientOptions = {}): OpenMeteoClient {
  async function getJson(url: string): Promise<unknown> {
    let pause = delayMs;
    for (let attempt = 1; ; attempt++) {
      await sleep(pause);
      let status: number | string;
      let retryAfterMs: number | null = null;
      try {
        const response = await fetchFn(url, {
          headers: { accept: "application/json", "user-agent": USER_AGENT },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) {
          return await response.json();
        }
        status = response.status;
        retryAfterMs = parseRetryAfter(response.headers.get("retry-after"), Date.now());
        if (status !== 429 && status < 500) {
          throw new Error(`Open-Meteo: ${status} ${await response.text()}`);
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith("Open-Meteo: ")) {
          throw err;
        }
        status = err instanceof Error ? err.name : String(err);
      }
      if (attempt >= ATTEMPTS) {
        throw new Error(`Open-Meteo: ${status} after ${ATTEMPTS} attempts`);
      }
      pause = Math.min(retryAfterMs ?? BACKOFF_MS[attempt - 1] ?? MAX_RETRY_AFTER_MS, MAX_RETRY_AFTER_MS);
    }
  }

  return {
    async forecast(points) {
      const url = `${FORECAST_API}?${forecastQuery(points).toString()}`;
      // A timeout, a 429 or a 5xx is tried again; an answer that doesn't parse is not.
      return parseForecast(await getJson(url), points.length);
    },
  };
}
