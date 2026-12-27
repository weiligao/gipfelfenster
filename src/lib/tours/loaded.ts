import type { LonLat } from "../geo";
import type { TravelStop } from "../travel/stop";
import type { ForecastPage } from "../weather/day";
import type { TourSource } from "./sources";
import type { RouteType, TourActivity } from "./tour";
import type { PointKind } from "./waypoint-kinds";

export interface TourSourceLink {
  source: TourSource;
  url: string;
  fetchedAt: string;
}

/** The same tour as another source or route has it: listed with the tour shown, not on its own. */
export interface SameTourLink extends TourSourceLink {
  id: number;
  title: string;
}

/** One day tour as the server loads it: plain values, so it can be cached as JSON. */
export interface Tour {
  id: number;
  activity: TourActivity;
  title: string;
  /**
   * Where it comes from, the primary source first: its values are the ones shown. Each with
   * the tour's page there and when the record was read (ISO).
   */
  sources: [TourSourceLink, ...TourSourceLink[]];
  /** Where else the same tour is. */
  alsoAt: SameTourLink[];
  /** The IDs of other tours that share most of the way (`relatedTours` in same-tour.ts); more are variants by their target (variants.ts). */
  variants: number[];
  /** A climb: Camptocamp's page on the way to its crag, when that is an entry of its own. */
  approachUrl: string | null;
  routeType: RouteType;
  /** Only from the first access point to the last. */
  oneWay: boolean;
  /** In how many days it can be done, e.g. [1, 2]; empty when its source doesn't say. */
  days: number[];
  grade: { label: string; original: string; rank: number } | null;
  ascentM: number | null;
  descentM: number | null;
  highestPointM: number | null;
  /** The aspects of its slopes (N, NE, …), as the source states them; empty when unknown. */
  aspects: string[];
  /** The node IDs of its access points and points in the order one does the tour; null when not known. */
  waypointOrder: number[] | null;
  /**
   * Where it starts or ends, each with the stops near it and, if MeteoSwiss has one, its
   * local forecast page: its own, or its locality's. None when the start isn't known, and only one of a
   * traverse's when its other end isn't. One can also be among the points (a hut).
   */
  accessPoints: {
    id: number;
    name: string;
    elevationM: number | null;
    position: LonLat;
    forecastPage: ForecastPage | null;
    stops: TravelStop[];
    /** What is there; null when only its source names it. */
    kind: PointKind | null;
    /**
     * Without a stop with a timetable near it: how far the nearest one is in a straight line, and the stop there that
     * the timetable data lacks.
     */
    remote: { stopM: number | null; untimed: TravelStop | null } | null;
  }[];
  /** Its summits, passes, huts, crags and waterfalls, where the weather is checked too. */
  points: {
    id: number;
    kind: PointKind;
    name: string;
    elevationM: number | null;
    position: LonLat;
    /** Only the waypoint's own: a village's forecast would be for the valley. */
    forecastPage: ForecastPage | null;
  }[];
  /** Whether a source has its line; only for the data check (`data-check.ts`). */
  hasLine: boolean;
}
