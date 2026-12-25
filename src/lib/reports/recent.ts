import type { TourActivity } from "../tours/tour";

/**
 * Recent reports: outings that people did and wrote up, shown with a tour so a visitor can
 * read how it went. Only what the source states (date, the reporter's rating of the
 * conditions, the snow line), each linked to the report; never part of a rating or a sort.
 */

/** How many days back a report counts, counted from today (not from the day searched). */
export const REPORT_DAYS = 14;
/** The most reports shown per tour, newest first. */
export const MAX_REPORTS = 3;

/** The reporter's own rating of the conditions, as Camptocamp asks for it. */
export const CONDITION_RATINGS = ["excellent", "good", "average", "poor", "awful"] as const;
type ConditionRating = (typeof CONDITION_RATINGS)[number];

export interface Report {
  id: number;
  /** The report itself. */
  url: string;
  /** The day of the outing (its last day), YYYY-MM-DD. */
  date: string;
  rating: ConditionRating | null;
  /** Where the snow started on the way up, as the reporter states it. */
  snowFromM: number | null;
}

/** A report with what it's matched by: the routes it was done on, and its activities. */
export interface StoredReport extends Report {
  routeIds: number[];
  activities: TourActivity[];
}

/** What the reports run stores: every report of the window, and the reports of each tour. */
export interface RecentReports {
  reports: Record<number, StoredReport>;
  /** Tour ID → its report IDs, newest first. */
  tours: Record<number, number[]>;
}

/** YYYY-MM-DD, `days` days before `date`. */
export function daysBefore(date: string, days: number): string {
  const time = new Date(`${date}T00:00:00Z`).getTime() - days * 86_400_000;
  return new Date(time).toISOString().slice(0, 10);
}

/** Newest first; on the same day, the later report first. */
export function byNewest(a: Report, b: Report): number {
  return b.date.localeCompare(a.date) || b.id - a.id;
}

/** The reports of a tour's entries from the last `REPORT_DAYS` days before `today`, newest first, at most `MAX_REPORTS`. */
export function recentReports(data: RecentReports, tourIds: readonly number[], today: string): Report[] {
  const from = daysBefore(today, REPORT_DAYS);
  return [...new Set(tourIds.flatMap((tourId) => data.tours[tourId] ?? []))]
    .map((id) => data.reports[id])
    .filter((report): report is StoredReport => report !== undefined && report.date >= from && report.date <= today)
    .sort(byNewest)
    .slice(0, MAX_REPORTS)
    .map(({ id, url, date, rating, snowFromM }) => ({ id, url, date, rating, snowFromM }));
}
