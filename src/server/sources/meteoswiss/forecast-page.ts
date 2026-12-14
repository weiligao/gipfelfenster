import "server-only";
import { forecastPageUrl } from "@/lib/sources/meteoswiss/forecast-page";

/**
 * Checks whether MeteoSwiss has a local forecast page for a place, for the Camptocamp import
 * (GitHub Actions only). One HEAD request per place, with a pause before each; a place is
 * checked again only when it changes or after `RECHECK_DAYS` (see
 * src/server/sources/swisstopo-localities/assign.ts).
 */

const TIMEOUT_MS = 20_000;
const USER_AGENT = "Gipfelfenster Camptocamp import (+https://github.com/weiligao/gipfelfenster)";

/** True: the page exists. False: MeteoSwiss says it doesn't (404). Null: no answer now; try next run. */
export type ForecastPageCheck = (place: string) => Promise<boolean | null>;

interface CheckOptions {
  fetch?: typeof fetch;
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createForecastPageCheck({
  fetch: fetchFn = fetch,
  delayMs = 1000,
  sleep = wait,
}: CheckOptions = {}): ForecastPageCheck {
  return async (place) => {
    await sleep(delayMs);
    try {
      const response = await fetchFn(forecastPageUrl(place, "de"), {
        method: "HEAD",
        headers: { "user-agent": USER_AGENT },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) {
        return true;
      }
      return response.status === 404 ? false : null;
    } catch {
      return null;
    }
  };
}
