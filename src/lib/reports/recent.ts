import type { TourActivity } from "../tours/tour";

/**
 * Reports: outings that people did and wrote up, shown with a tour so a visitor can
 * read how it went. Only what the source states (date, the reported difficulty, the reporter's rating of the
 * conditions, the snow line), each linked to the report; never part of a rating or a sort.
 */

/** How many days back a report counts as recent, counted from today (not from the day searched). */
export const REPORT_DAYS = 14;
/** The last reports shown with a tour, newest first; the others load when someone asks for them. */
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

/** A report as the page shows it: how the conditions were is only of use while it is recent. */
export interface ShownReport extends Report {
  /** The difficulty as reported, on the scale of the tour's type. */
  grade: string | null;
  recent: boolean;
}

/** A report with what it's matched by: the routes it was done on, and its activities. */
export interface StoredReport extends Report {
  routeIds: number[];
  activities: TourActivity[];
  /** The reported difficulty per tour type. Missing in what was stored before January 2027. */
  grades?: Partial<Record<TourActivity, string>>;
}

/** One of all reports of a route for one tour type (`route_reports`). */
export type RouteReport = Pick<ShownReport, "id" | "date" | "grade" | "rating" | "snowFromM">;

/** What the reports run stores for the lists: the recent reports, and every tour's last `MAX_REPORTS`. */
export interface RecentReports {
  reports: Record<number, StoredReport>;
  /** Tour ID → its report IDs, newest first; empty when it has none, missing while its route wasn't asked for yet. */
  tours: Record<number, number[]>;
  /** Tour ID → how many it has in all, once its route is complete. Like the two below, missing before January 2027. */
  totals?: Record<number, number>;
  /** The Camptocamp routes whose reports are all in `route_reports`. */
  complete?: number[];
  /** The reports listed in this run's last `REPORT_DAYS` days: one that is missing in the next was deleted. */
  recent?: number[];
}

/** YYYY-MM-DD, `days` days before `date`. */
export function daysBefore(date: string, days: number): string {
  const time = new Date(`${date}T00:00:00Z`).getTime() - days * 86_400_000;
  return new Date(time).toISOString().slice(0, 10);
}

/** Newest first; on the same day, the later report first. */
export function byNewest(a: Pick<Report, "id" | "date">, b: Pick<Report, "id" | "date">): number {
  return b.date.localeCompare(a.date) || b.id - a.id;
}

/** Whether a report is from the last `REPORT_DAYS` days before `today`. */
export const isRecent = ({ date }: Pick<Report, "date">, today: string) => date >= daysBefore(today, REPORT_DAYS);

/**
 * The last `MAX_REPORTS` reports of a tour's entries, however old, newest first. Null where it isn't known yet whether there is one.
 */
export function shownReports(
  data: RecentReports,
  { ids: tourIds, activity }: { ids: readonly number[]; activity: TourActivity },
  today: string,
): ShownReport[] | null {
  const reports = [...new Set(tourIds.flatMap((tourId) => data.tours[tourId] ?? []))]
    .map((id) => data.reports[id])
    .filter((report): report is StoredReport => report !== undefined && report.date <= today)
    .sort(byNewest)
    .map(({ id, url, date, grades, rating, snowFromM }) => ({
      id,
      url,
      date,
      grade: grades?.[activity] ?? null,
      rating,
      snowFromM,
      recent: isRecent({ date }, today),
    }));
  if (reports.length === 0 && tourIds.some((tourId) => data.tours[tourId] === undefined)) {
    return null;
  }
  return reports.slice(0, MAX_REPORTS);
}

/** Whether a tour's entries have more reports than `shownReports` gives; not before all of them are complete, as `route_reports` lacks the others'. */
export function hasMoreReports({ tours, totals }: RecentReports, tourIds: readonly number[]): boolean {
  const counts = tourIds.map((tourId) => totals?.[tourId]);
  return (
    !counts.includes(undefined) &&
    (counts.some((count = 0) => count > MAX_REPORTS) ||
      new Set(tourIds.flatMap((tourId) => tours[tourId] ?? [])).size > MAX_REPORTS)
  );
}
