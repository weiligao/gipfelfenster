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
 * pause that keeps a run at about 500 points a minute. GitHub's runners share IP addresses, and
 * the limits count per address, so other projects can use up a minute's share: each answer says
 * what is left of it (`X-RateLimit-Remaining`, `X-RateLimit-Reset`), and when that is less than
 * a request, the next one waits for the reset. Refusals are logged with Open-Meteo's reason.
 * From GitHub's runners, Open-Meteo's server now and then accepts no new connections for a few
 * seconds, on every runner at once: a request that gets no answer is tried again soon, without
 * counting against the attempts left for refusals.
 */

/** Points per request: keeps the URL well under common length limits. */
export const BATCH = 50;
const TIMEOUT_MS = 60_000;
const ATTEMPTS = 5;
const BACKOFF_MS = [60_000, 120_000, 300_000, 600_000];
/** A request that got no answer: tried again after a short wait, this many times. */
const UNANSWERED_ATTEMPTS = 10;
const UNANSWERED_RETRY_MS = 10_000;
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
  now?: () => number;
  log?: (line: string) => void;
}

/** Milliseconds until the rate-limit window resets, when less than a request's share is left. */
function untilReset(headers: Headers, now: number): number | null {
  const remaining = Number(headers.get("x-ratelimit-remaining"));
  const reset = Number(headers.get("x-ratelimit-reset"));
  if (!headers.has("x-ratelimit-remaining") || !Number.isFinite(remaining) || remaining >= BATCH) {
    return null;
  }
  return Number.isFinite(reset) ? Math.max(0, reset * 1000 - now) + 1000 : null;
}

/**
 * What went wrong when no answer came: fetch's own error says little ("TypeError: fetch failed"),
 * its cause names the network error (a reset connection, a timeout, a cut-off body).
 */
function describeError(err: unknown): string {
  if (!(err instanceof Error)) {
    return String(err);
  }
  const cause: unknown = err.cause;
  let detail = "";
  if (cause instanceof Error) {
    const code = "code" in cause && typeof cause.code === "string" ? `${cause.code} ` : "";
    detail = ` (${code}${cause.message})`;
  }
  return `${err.name}: ${err.message}${detail}`;
}

/** Open-Meteo's reason for a refusal, from its JSON body, or the body itself. */
async function reasonOf(response: Response): Promise<string> {
  const text = await response.text();
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === "object") {
      return "reason" in body && typeof body.reason === "string" ? body.reason : "";
    }
  } catch {
    // Not JSON: the text is the reason.
  }
  return text.slice(0, 200);
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createOpenMeteoClient({
  fetch: fetchFn = fetch,
  delayMs = 6000,
  sleep = wait,
  now = Date.now,
  log = () => {},
}: ClientOptions = {}): OpenMeteoClient {
  // The wait before the next request: the usual pause, or until the window resets.
  let nextPause = delayMs;

  async function getJson(url: string): Promise<unknown> {
    let pause = nextPause;
    let refused = 0;
    let unanswered = 0;
    for (;;) {
      await sleep(pause);
      let status: number | string;
      let retryAfterMs: number | null = null;
      const started = now();
      try {
        const response = await fetchFn(url, {
          headers: { accept: "application/json", "user-agent": USER_AGENT },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        const reset = untilReset(response.headers, now());
        if (response.ok) {
          // Capped like a retry: a reported hourly or daily window mustn't outlast the job.
          nextPause = Math.max(delayMs, Math.min(reset ?? 0, MAX_RETRY_AFTER_MS));
          if (nextPause > delayMs) {
            log(`Open-Meteo: rate limit almost used up; waiting ${Math.round(nextPause / 1000)} s for its reset`);
          }
          return await response.json();
        }
        status = response.status;
        retryAfterMs = parseRetryAfter(response.headers.get("retry-after"), now()) ?? reset;
        const reason = await reasonOf(response);
        // A daily limit doesn't lift within a run: stop with the reason.
        if ((status !== 429 && status < 500) || /daily/i.test(reason)) {
          throw new Error(`Open-Meteo: ${status} ${reason}`);
        }
        status = reason ? `${status} (${reason})` : status;
      } catch (err) {
        if (err instanceof Error && err.message.startsWith("Open-Meteo: ")) {
          throw err;
        }
        status = `${describeError(err)} after ${Math.round((now() - started) / 1000)} s`;
        unanswered++;
        if (unanswered >= UNANSWERED_ATTEMPTS) {
          throw new Error(`Open-Meteo: ${status}, no answer in ${UNANSWERED_ATTEMPTS} attempts`);
        }
        pause = UNANSWERED_RETRY_MS;
        log(
          `Open-Meteo: ${status}; no answer ${unanswered} of ${UNANSWERED_ATTEMPTS} times, trying again in ${pause / 1000} s`,
        );
        continue;
      }
      refused++;
      if (refused >= ATTEMPTS) {
        throw new Error(`Open-Meteo: ${status} after ${ATTEMPTS} attempts`);
      }
      pause = Math.min(retryAfterMs ?? BACKOFF_MS[refused - 1] ?? MAX_RETRY_AFTER_MS, MAX_RETRY_AFTER_MS);
      log(`Open-Meteo: ${status}; attempt ${refused} of ${ATTEMPTS}, trying again in ${Math.round(pause / 1000)} s`);
    }
  }

  return {
    async forecast(points) {
      const url = `${FORECAST_API}?${forecastQuery(points).toString()}`;
      // No answer, a 429 or a 5xx is tried again; an answer that doesn't parse is not.
      return parseForecast(await getJson(url), points.length);
    },
  };
}
