import "server-only";
import { z } from "zod";
import { parseOutingList } from "@/lib/sources/camptocamp/outing";
import { HUT_TYPES, parseHutList, type CamptocampHut } from "@/lib/sources/camptocamp/hut";
import type { CamptocampActivity } from "@/lib/sources/camptocamp/record";

/**
 * Camptocamp API v6 client for the Camptocamp import and the reports run (GitHub Actions only,
 * never the app).
 * Requests go one at a time with a pause between them, to stay a polite guest on a
 * volunteer-run service.
 */

const API = "https://api.camptocamp.org";
/** Camptocamp's area ID for Switzerland. */
const SWITZERLAND = 14067;
const PAGE_SIZE = 100;
const TIMEOUT_MS = 30_000;
const ATTEMPTS = 3;
/** Waits before the 2nd and 3rd attempt when the response doesn't say how long to wait. */
const BACKOFF_MS = [30_000, 120_000];
/** Longest wait a Retry-After can ask for; the job has a time limit of five hours. */
const MAX_RETRY_AFTER_MS = 10 * 60_000;
/** Says who is asking, so Camptocamp's admins can find the project instead of blocking it. */
const USER_AGENT = "Gipfelfenster (+https://github.com/weiligao/gipfelfenster)";

const listSchema = z.object({
  total: z.number(),
  documents: z.array(z.object({ document_id: z.number().int(), version: z.number().int() })),
});

const outingsSchema = z.object({ total: z.number(), documents: z.array(z.unknown()) });

export interface CamptocampClient {
  /** Route ID → version of every Swiss route for the activity. */
  listRoutes(activity: CamptocampActivity): Promise<Map<number, number>>;
  /** The full route record in German (`cook=de`), or null when it no longer exists. */
  getRoute(id: number): Promise<unknown>;
  /** The same with its texts in every language it has. */
  getRouteTexts(id: number): Promise<unknown>;
  /** IDs of the Swiss outings for the activity from `from` to `to` (YYYY-MM-DD, both included). */
  listOutings(activity: CamptocampActivity, from: string, to: string): Promise<number[]>;
  /** Every outing of a route as a listing has it, newest first. */
  listRouteOutings(routeId: number): Promise<unknown[]>;
  /** The outing record with its routes, or null when it no longer exists. */
  getOuting(id: number): Promise<unknown>;
  /** Every Swiss hut, without its website. */
  listHuts(): Promise<CamptocampHut[]>;
  /** The full record of a hut or another waypoint, or null when it no longer exists. */
  getWaypoint(id: string): Promise<unknown>;
}

interface ClientOptions {
  fetch?: typeof fetch;
  /** Pause before each request; a retry waits longer (see `BACKOFF_MS`, `Retry-After`). */
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createCamptocampClient({
  fetch: fetchFn = fetch,
  delayMs = 1000,
  sleep = wait,
}: ClientOptions = {}): CamptocampClient {
  /**
   * GET with retries: a run makes thousands of requests over an hour or more, so a
   * timeout, a 429 or a 5xx now and then is expected. A retry waits as long as the
   * response's Retry-After asks (up to ten minutes), otherwise 30 s and then 2 min.
   * Null for a 404.
   */
  async function get(path: string): Promise<unknown> {
    let pause = delayMs;
    for (let attempt = 1; ; attempt++) {
      await sleep(pause);
      let status: number | string;
      let retryAfterMs: number | null = null;
      try {
        const response = await fetchFn(`${API}${path}`, {
          headers: { accept: "application/json", "user-agent": USER_AGENT },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) {
          return await response.json();
        }
        if (response.status === 404) {
          return null;
        }
        status = response.status;
        retryAfterMs = parseRetryAfter(response.headers.get("retry-after"), Date.now());
        if (status !== 429 && status < 500) {
          throw new Error(`GET ${path}: ${status}`);
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith("GET ")) {
          throw err;
        }
        status = err instanceof Error ? err.name : String(err);
      }
      if (attempt >= ATTEMPTS) {
        throw new Error(`GET ${path}: ${status} after ${ATTEMPTS} attempts`);
      }
      pause = Math.min(retryAfterMs ?? BACKOFF_MS[attempt - 1] ?? MAX_RETRY_AFTER_MS, MAX_RETRY_AFTER_MS);
    }
  }

  return {
    async listRoutes(activity) {
      const versions = new Map<number, number>();
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const page = listSchema.parse(
          await get(`/routes?a=${SWITZERLAND}&act=${activity}&limit=${PAGE_SIZE}&offset=${offset}`),
        );
        for (const route of page.documents) {
          versions.set(route.document_id, route.version);
        }
        if (offset + PAGE_SIZE >= page.total) {
          return versions;
        }
        // A short list would withdraw the routes it misses (see `runCamptocampImport`).
        if (page.documents.length === 0) {
          throw new Error(`Route list for ${activity} ended at ${offset} of ${page.total}`);
        }
      }
    },
    getRoute(id) {
      return get(`/routes/${id}?cook=de`);
    },
    getRouteTexts(id) {
      return get(`/routes/${id}`);
    },
    async listOutings(activity, from, to) {
      const ids: number[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const page = parseOutingList(
          await get(`/outings?a=${SWITZERLAND}&act=${activity}&date=${from},${to}&limit=${PAGE_SIZE}&offset=${offset}`),
        );
        ids.push(...page.ids);
        if (page.ids.length === 0 || offset + PAGE_SIZE >= page.total) {
          return ids;
        }
      }
    },
    async listRouteOutings(routeId) {
      const outings: unknown[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const page = outingsSchema.parse(await get(`/outings?r=${routeId}&limit=${PAGE_SIZE}&offset=${offset}`));
        outings.push(...page.documents);
        if (page.documents.length === 0 || offset + PAGE_SIZE >= page.total) {
          return outings;
        }
      }
    },
    getOuting(id) {
      return get(`/outings/${id}`);
    },
    async listHuts() {
      const huts: CamptocampHut[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const page = parseHutList(
          await get(`/waypoints?a=${SWITZERLAND}&wtyp=${HUT_TYPES.join(",")}&limit=${PAGE_SIZE}&offset=${offset}`),
        );
        huts.push(...page.huts);
        if (page.count === 0 || offset + PAGE_SIZE >= page.total) {
          return huts;
        }
      }
    },
    getWaypoint(id) {
      return get(`/waypoints/${id}`);
    },
  };
}

/** Retry-After in milliseconds: either seconds or an HTTP date. Null when absent or unreadable. */
export function parseRetryAfter(value: string | null, now: number): number | null {
  if (value === null || value.trim() === "") {
    return null;
  }
  if (/^\d+$/.test(value.trim())) {
    return Number(value.trim()) * 1000;
  }
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - now);
}
