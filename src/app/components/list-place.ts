import type { TourSummary } from "@/lib/tours/summary";

/**
 * Where the visitor left the list or the map for a tour's page, to go back there. In memory only: it is gone once the
 * page is loaded anew, and the way back then leads to the tours of the same activity.
 */
/** Without its language, as `localePath` takes it. */
let place: string | null = null;
let appended: { query: string; page: number; tours: TourSummary[] } | null = null;

export function rememberPlace(path: string): void {
  place = path;
}

export function lastPlace(): string | null {
  return place;
}

/** The rows "Mehr anzeigen" added to the list of `query`. */
export function rememberRows(query: string, page: number, tours: TourSummary[]): void {
  appended = { query, page, tours };
}

export function lastRows(query: string) {
  return appended?.query === query ? appended : null;
}
