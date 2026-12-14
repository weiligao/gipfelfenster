import "server-only";
import { unstable_cache } from "next/cache";
import type { TourActivity } from "@/lib/catalogue/camptocamp";
import { filterTours } from "@/lib/catalogue/tour-filter";
import type { TourResults } from "@/lib/catalogue/tour-summary";
import { nextDay, type TourSearch } from "@/lib/tour-search";
import type { LinkStop } from "@/lib/travel/sbb-link";
import { catalogueVersion, loadTours } from "@/server/catalogue/tours";
import { appDb } from "@/server/db/client";
import { loadTravelDay, travelMeta, type TravelMeta } from "@/server/travel/store";

/**
 * The search behind the home page. Neon's free plan allows 5 GB of data transfer a month,
 * so the database is read only when something changed: the catalogue once per import and
 * activity, the travel times once per nightly version, origin and date (Next's data cache,
 * kept across requests and deployments). The versions themselves are checked every 5 minutes.
 */

const versions = unstable_cache(
  async () => ({ catalogue: await catalogueVersion(appDb()), travel: await travelMeta(appDb()) }),
  ["versions"],
  { revalidate: 300 },
);

/** The version is part of the cache key: a new import is read fresh. */
const tours = unstable_cache(async (activity: TourActivity, _version: string | null) => loadTours(appDb(), activity));

const travelDay = unstable_cache(async (version: number, origin: string, date: string) =>
  loadTravelDay(appDb(), version, origin, date),
);

export interface DaySearch {
  results: TourResults;
  /** The day searched, YYYY-MM-DD. */
  date: string;
  /** The dates travel times exist for, or null before the first nightly run. */
  travelDates: Pick<TravelMeta, "firstDate" | "lastDate"> | null;
  /** Whether the results include the day by public transport. */
  withTravel: boolean;
}

export async function searchDay(search: TourSearch, origin: LinkStop, today: string): Promise<DaySearch> {
  const current = await versions();
  const date = search.date ?? nextDay(today);
  const meta = current.travel;
  const covered = meta !== null && date >= meta.firstDate && date <= meta.lastDate;
  const [catalogue, entries] = await Promise.all([
    tours(search.activity, current.catalogue),
    covered ? travelDay(meta.version, origin.id, date) : null,
  ]);
  const travel = entries && { out: new Map(entries.out), back: new Map(entries.back) };
  return {
    results: filterTours(catalogue, search, travel),
    date,
    travelDates: meta && { firstDate: meta.firstDate, lastDate: meta.lastDate },
    withTravel: travel !== null,
  };
}
