import "server-only";
import { unstable_cache } from "next/cache";
import type { TourActivity } from "@/lib/catalogue/camptocamp";
import { filterTours, type CatalogueTour } from "@/lib/catalogue/tour-filter";
import { PACK_FORMAT, packTours, unpackTours } from "@/lib/catalogue/tour-pack";
import type { TourResults } from "@/lib/catalogue/tour-summary";
import { nextDay, type TourSearch } from "@/lib/tour-search";
import { decodeTravelRow } from "@/lib/travel/rows";
import type { TravelStop } from "@/lib/travel/stop";
import type { TravelDay } from "@/lib/travel/tour-day";
import { catalogueVersion, loadTours } from "@/server/catalogue/tours";
import { appDb } from "@/server/db/client";
import { createMemo } from "@/server/memo";
import { loadTravelDay, travelMeta, type TravelMeta } from "@/server/travel/store";

/**
 * The search behind the home page, with three layers so a search usually reads nothing:
 * 1. this instance's memory (`createMemo`): a warm instance answers from here;
 * 2. Next's data cache, shared by all instances and kept across deployments: read when an
 *    instance starts cold or a version changes. Billed per 8 KB read, so entries are compact;
 * 3. the database: read once per catalogue import and activity, and once per nightly travel
 *    version, origin and date (Neon's free plan allows 5 GB of transfer a month).
 * The versions are rechecked in memory every minute and in the data cache every 5 minutes.
 */

const VERSIONS_IN_MEMORY_MS = 60_000;

const cachedVersions = unstable_cache(
  async () => ({ catalogue: await catalogueVersion(appDb()), travel: await travelMeta(appDb()) }),
  ["versions"],
  { revalidate: 300 },
);

let versionsInMemory: { at: number; value: ReturnType<typeof cachedVersions> } | null = null;

function versions() {
  const now = Date.now();
  if (!versionsInMemory || now - versionsInMemory.at >= VERSIONS_IN_MEMORY_MS) {
    const value = cachedVersions();
    versionsInMemory = { at: now, value };
    value.catch(() => {
      if (versionsInMemory?.value === value) {
        versionsInMemory = null;
      }
    });
  }
  return versionsInMemory.value;
}

/** The import's version and the cached form's are part of the key: either change is read fresh. */
const cachedTours = unstable_cache(
  async (activity: TourActivity, _version: string | null) => packTours(activity, await loadTours(appDb(), activity)),
  ["tours", String(PACK_FORMAT)],
);
const toursInMemory = createMemo<CatalogueTour[]>();

function tours(activity: TourActivity, version: string | null) {
  const key = `${activity}|${version ?? ""}`;
  // Only the current import of each activity is kept.
  toursInMemory.retain((known) => !known.startsWith(`${activity}|`) || known === key);
  return toursInMemory.get(key, async () => unpackTours(await cachedTours(activity, version)));
}

const cachedTravelDay = unstable_cache(async (version: number, origin: string, date: string) =>
  loadTravelDay(appDb(), version, origin, date),
);
const travelInMemory = createMemo<TravelDay | null>();

function travelDay(version: number, origin: string, date: string) {
  // The live version and the one before it, which pages may still ask for for a few minutes.
  travelInMemory.retain((known) => Number(known.split("|")[0]) >= version - 1);
  return travelInMemory.get(`${version}|${origin}|${date}`, async () => {
    const entries = await cachedTravelDay(version, origin, date);
    const decode = (base64: string) => decodeTravelRow(Buffer.from(base64, "base64"));
    return entries && { out: decode(entries.out), back: decode(entries.back) };
  });
}

export interface DaySearch {
  results: TourResults;
  /** The day searched, YYYY-MM-DD. */
  date: string;
  /** The dates travel times exist for, or null before the first nightly run. */
  travelDates: Pick<TravelMeta, "firstDate" | "lastDate"> | null;
  /** Whether the results include the day by public transport. */
  withTravel: boolean;
}

export async function searchDay(search: TourSearch, origin: TravelStop, today: string): Promise<DaySearch> {
  const current = await versions();
  const date = search.date ?? nextDay(today);
  const meta = current.travel;
  const covered = meta !== null && date >= meta.firstDate && date <= meta.lastDate;
  const [all, travel] = await Promise.all([
    tours(search.activity, current.catalogue),
    covered ? travelDay(meta.version, origin.id, date) : null,
  ]);
  return {
    results: filterTours(all, search, travel),
    date,
    travelDates: meta && { firstDate: meta.firstDate, lastDate: meta.lastDate },
    withTravel: travel !== null,
  };
}
