import type { TourActivity } from "../tours/tour";

/**
 * Reports: outings that people did and wrote up, shown with a tour so a visitor can
 * read how it went. Only what the source states (date, the reporter's rating of the
 * conditions, the snow line), each linked to the report; never part of a rating or a sort.
 */

/** How many days back a report counts as recent, counted from today (not from the day searched). */
export const REPORT_DAYS = 14;
/** The last reports kept and shown per tour, newest first. */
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
  recent: boolean;
}

/** A report with what it's matched by: the routes it was done on, and its activities. */
export interface StoredReport extends Report {
  routeIds: number[];
  activities: TourActivity[];
}

/** What the reports run stores: the recent reports, and every tour's last `MAX_REPORTS`. */
export interface RecentReports {
  reports: Record<number, StoredReport>;
  /** Tour ID → its report IDs, newest first; empty when it has none, missing while its route wasn't asked for yet. */
  tours: Record<number, number[]>;
  /**
   * The Camptocamp routes whose last `MAX_REPORTS` were asked for. Missing in what was stored before January 2027,
   * when only the last one was kept.
   */
  listed?: number[];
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

/** Whether a report is from the last `REPORT_DAYS` days before `today`. */
export const isRecent = ({ date }: Pick<Report, "date">, today: string) => date >= daysBefore(today, REPORT_DAYS);

/**
 * The last `MAX_REPORTS` reports of a tour's entries, however old, newest first. Null where it isn't known yet whether there is one.
 */
export function shownReports(data: RecentReports, tourIds: readonly number[], today: string): ShownReport[] | null {
  const reports = [...new Set(tourIds.flatMap((tourId) => data.tours[tourId] ?? []))]
    .map((id) => data.reports[id])
    .filter((report): report is StoredReport => report !== undefined && report.date <= today)
    .sort(byNewest)
    .map(({ id, url, date, rating, snowFromM }) => ({
      id,
      url,
      date,
      rating,
      snowFromM,
      recent: isRecent({ date }, today),
    }));
  if (reports.length === 0 && tourIds.some((tourId) => data.tours[tourId] === undefined)) {
    return null;
  }
  return reports.slice(0, MAX_REPORTS);
}
