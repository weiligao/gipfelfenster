import { withBuffer } from "../duration";
import type { Sourced } from "../sourced";
import { LAST_HOME, PAGE_SIZE, type Range, type TourSearch } from "../tour-search";
import type { LinkStop } from "../travel/sbb-link";
import { travelMinutes } from "../travel/timeline";
import { planTourDay, type TravelDay } from "../travel/tour-day";
import { CAMPTOCAMP_LICENCE, type RouteType, type TourActivity } from "./camptocamp";
import type { TourResults, TourStop, TourSummary } from "./tour-summary";

/**
 * Filtering, sorting and paging of the day tours, in memory: the server loads (and
 * caches) every tour of an activity once, so a search costs no database read.
 */

/** One day tour as the server loads it: plain values, so it can be cached as JSON. */
export interface CatalogueTour {
  id: number;
  activity: TourActivity;
  title: string;
  url: string;
  routeType: RouteType;
  grade: { label: string; original: string; rank: number } | null;
  ascentM: number | null;
  descentM: number | null;
  highestPointM: number | null;
  /** Moving time with Munter's rates, without buffer; null when unknown. */
  durationMin: number | null;
  /** The ascent's share of the moving time (0–1). */
  ascentShare: number;
  /** When the route was read from Camptocamp (ISO). */
  fetchedAt: string;
  /** Where it starts or ends, each with its nearest stop and the straight line to it. */
  accessPoints: { stops: (LinkStop & { distanceM: number })[] }[];
  /** When the stops were read from the timetable (ISO). */
  stopsAsOf: string;
}

const GTFS = {
  source: { name: "opentransportdata.swiss", url: "https://opentransportdata.swiss/" },
  licence: { name: "opentransportdata.swiss", url: "https://opentransportdata.swiss/en/terms-of-use/" },
};

/** `value` within `range` (null ends open); an unknown value passes unless hidden. */
function within(value: number | null, range: Range, hideUnknown: boolean): boolean {
  if (value === null) {
    return !hideUnknown;
  }
  return (range.min === null || value >= range.min) && (range.max === null || value <= range.max);
}

function summary(tour: CatalogueTour, bufferPercent: number): Omit<TourSummary, "day"> {
  const camptocamp = <T>(value: T, method: Sourced<T>["method"]): Sourced<T> => ({
    value,
    source: { name: "Camptocamp", url: tour.url },
    licence: CAMPTOCAMP_LICENCE,
    asOf: tour.fetchedAt,
    method,
  });
  const stated = (value: number | null) => (value === null ? null : camptocamp(value, "stated"));
  const byId = new Map<string, TourStop>();
  for (const stop of tour.accessPoints.flatMap((point) => point.stops)) {
    const known = byId.get(stop.id);
    if (!known || stop.distanceM < known.distanceM.value) {
      // Straight line from the access point (Camptocamp) to the stop (GTFS).
      byId.set(stop.id, {
        id: stop.id,
        name: stop.name,
        distanceM: { ...GTFS, value: stop.distanceM, asOf: tour.stopsAsOf, method: "calculated" },
      });
    }
  }
  return {
    id: tour.id,
    activity: tour.activity,
    title: tour.title,
    url: tour.url,
    routeType: tour.routeType,
    grade: tour.grade && camptocamp({ label: tour.grade.label, original: tour.grade.original }, "parsed"),
    ascentM: stated(tour.ascentM),
    descentM: stated(tour.descentM),
    highestPointM: stated(tour.highestPointM),
    duration: tour.durationMin === null ? null : camptocamp(withBuffer(tour.durationMin, bufferPercent), "calculated"),
    stops: [...byId.values()].sort((a, b) => a.distanceM.value - b.distanceM.value || a.name.localeCompare(b.name)),
  };
}

const byTitle = (a: TourSummary, b: TourSummary) => a.title.localeCompare(b.title, "de") || a.id - b.id;

/** Minutes in trains and buses there and back; null without a way home. */
function travelOf(tour: TourSummary): number | null {
  return tour.day ? travelMinutes(tour.day) : null;
}

/**
 * The tours of `tours` (one activity) matching `search`. With `travel`, each tour gets its
 * day, tours that can't be done that day drop out, and the travel limit applies.
 */
export function filterTours(
  tours: readonly CatalogueTour[],
  search: TourSearch,
  travel: TravelDay | null,
): TourResults {
  const ranks = new Set(search.grades.flatMap((grade) => grade.ranks));
  const hours = (range: Range): Range => ({
    min: range.min === null ? null : range.min * 60,
    max: range.max === null ? null : range.max * 60,
  });
  const limits = { earliestDeparture: search.leaveFrom, homeBy: search.homeBy ?? LAST_HOME };
  const matching: TourSummary[] = [];
  for (const tour of tours) {
    if (
      tour.activity !== search.activity ||
      (ranks.size > 0 && (tour.grade ? !ranks.has(tour.grade.rank) : search.hideUnknown)) ||
      !within(tour.ascentM, search.ascentM, search.hideUnknown)
    ) {
      continue;
    }
    const minutes = tour.durationMin === null ? null : withBuffer(tour.durationMin, search.bufferPercent);
    if (!within(minutes, hours(search.hours), search.hideUnknown)) {
      continue;
    }
    if (travel === null) {
      matching.push({ ...summary(tour, search.bufferPercent), day: null });
      continue;
    }
    const times = minutes === null ? null : { minutes, ascentShare: tour.ascentShare };
    const day = planTourDay(tour, travel, times, limits);
    // Without a duration only the way there is known: shown unless unknown values are hidden.
    const fits = day !== null && (times === null ? !search.hideUnknown : day.home !== null);
    const total = day && travelMinutes(day);
    if (!fits || (search.travelHours !== null && total !== null && total > search.travelHours * 60)) {
      continue;
    }
    matching.push({ ...summary(tour, search.bufferPercent), day });
  }

  if (travel !== null && search.sort === "travel") {
    matching.sort((a, b) => {
      const ta = travelOf(a);
      const tb = travelOf(b);
      if (ta === tb) {
        return byTitle(a, b);
      }
      if (ta === null || tb === null) {
        return ta === null ? 1 : -1;
      }
      return ta - tb;
    });
  } else {
    matching.sort(byTitle);
  }

  const total = matching.length;
  // An old link can ask for more pages than the results have: show them all.
  const page = Math.min(search.page, Math.max(1, Math.ceil(total / PAGE_SIZE)));
  return {
    total,
    available: tours.filter((tour) => tour.activity === search.activity).length,
    page,
    tours: matching.slice(0, page * PAGE_SIZE),
  };
}
