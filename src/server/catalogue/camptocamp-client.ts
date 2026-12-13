import "server-only";
import { z } from "zod";
import type { TourActivity } from "@/lib/catalogue/camptocamp";

/**
 * Camptocamp API v6 client for the catalogue import (GitHub Actions only, never the app).
 * Requests go one at a time with a pause between them, to stay a polite guest on a
 * volunteer-run service.
 */

const API = "https://api.camptocamp.org";
/** Camptocamp's area ID for Switzerland. */
const SWITZERLAND = 14067;
const PAGE_SIZE = 100;
const TIMEOUT_MS = 30_000;
const ATTEMPTS = 3;

const listSchema = z.object({
  total: z.number(),
  documents: z.array(z.object({ document_id: z.number().int(), version: z.number().int() })),
});

export interface CamptocampClient {
  /** Route ID → version of every Swiss route for the activity. */
  listRoutes(activity: TourActivity): Promise<Map<number, number>>;
  /** The full route record in German (`cook=de`), or null when it no longer exists. */
  getRoute(id: number): Promise<unknown>;
}

interface ClientOptions {
  fetch?: typeof fetch;
  /** Pause before each request. */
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
   * timeout, a 429 or a 5xx now and then is expected. Null for a 404.
   */
  async function get(path: string): Promise<unknown> {
    for (let attempt = 1; ; attempt++) {
      await sleep(delayMs * attempt);
      let status: number | string;
      try {
        const response = await fetchFn(`${API}${path}`, {
          headers: { accept: "application/json" },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) {
          return await response.json();
        }
        if (response.status === 404) {
          return null;
        }
        status = response.status;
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
        if (page.documents.length === 0 || offset + PAGE_SIZE >= page.total) {
          return versions;
        }
      }
    },
    getRoute(id) {
      return get(`/routes/${id}?cook=de`);
    },
  };
}
