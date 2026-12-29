import "server-only";
import { websiteUrl } from "@/lib/places/links";
import { rows } from "@/server/travel/feed";

/** GTFS route types of lifts and funiculars, basic and extended. */
const LIFT_ROUTES = /^(5|6|7|13\d\d|1400)$/;

/**
 * The website of the company whose lifts serve each stop, by stop number, from the unzipped GTFS feed. Only for the
 * companies that have one there: the feed gives sbb.ch for many others. A stop that several serve gets the one with the
 * most trips.
 */
export async function readLiftOperators(dir: string): Promise<Map<string, string>> {
  const websites = new Map<string, string>();
  for await (const row of rows(dir, "agency.txt")) {
    const url = websiteUrl(row("agency_url"));
    if (url && !/(^|\.)sbb\.ch$/.test(new URL(url).hostname)) {
      websites.set(row("agency_id"), url);
    }
  }
  const routes = new Map<string, string>();
  for await (const row of rows(dir, "routes.txt")) {
    const url = websites.get(row("agency_id"));
    if (url && LIFT_ROUTES.test(row("route_type"))) {
      routes.set(row("route_id"), url);
    }
  }
  const trips = new Map<string, string>();
  for await (const row of rows(dir, "trips.txt")) {
    const url = routes.get(row("route_id"));
    if (url) {
      trips.set(row("trip_id"), url);
    }
  }
  const numbers = new Map<string, string>();
  for await (const row of rows(dir, "stops.txt")) {
    numbers.set(row("stop_id"), row("didok"));
  }
  const served = new Map<string, Map<string, number>>();
  for await (const row of rows(dir, "stop_times.txt")) {
    const url = trips.get(row("trip_id"));
    const stop = url && numbers.get(row("stop_id"));
    if (stop) {
      const counts = served.get(stop) ?? new Map<string, number>();
      counts.set(url, (counts.get(url) ?? 0) + 1);
      served.set(stop, counts);
    }
  }
  return new Map([...served].map(([stop, counts]) => [stop, [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0]]));
}
