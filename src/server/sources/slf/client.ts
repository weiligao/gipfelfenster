import "server-only";

/**
 * SLF bulletin client for the avalanche pipeline (GitHub Actions only, never the app): two
 * requests a run, so a failed one is tried once more after a pause; if that fails too, the run
 * fails and the page keeps the bulletin it has.
 */

const API = "https://aws.slf.ch/api/bulletin/caaml/de/geojson";
const TIMEOUT_MS = 60_000;
const RETRY_AFTER_MS = 30_000;
const USER_AGENT = "Gipfelfenster avalanche pipeline (+https://github.com/weiligao/gipfelfenster)";

export interface SlfClient {
  /** The bulletin in German, as CAAML GeoJSON, valid at `activeAt` (an ISO time). */
  bulletin(activeAt: string): Promise<unknown>;
}

interface ClientOptions {
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createSlfClient({ fetch: fetchFn = fetch, sleep = wait }: ClientOptions = {}): SlfClient {
  return {
    async bulletin(activeAt) {
      const url = `${API}?activeAt=${encodeURIComponent(activeAt)}`;
      let failure: unknown;
      for (let attempt = 1; attempt <= 2; attempt++) {
        if (attempt > 1) {
          await sleep(RETRY_AFTER_MS);
        }
        try {
          const response = await fetchFn(url, {
            headers: { accept: "application/geo+json, application/json", "user-agent": USER_AGENT },
            signal: AbortSignal.timeout(TIMEOUT_MS),
          });
          if (response.ok) {
            return (await response.json()) as unknown;
          }
          failure = new Error(`SLF answered ${response.status} for ${url}`);
        } catch (err) {
          failure = err;
        }
      }
      throw failure;
    },
  };
}
