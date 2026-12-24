import type { LonLat } from "../geo";
import type { TravelStop } from "../travel/stop";
import type { ForecastPage } from "../weather/day";
import type { TourSource } from "./sources";
import type { ClimbMethod, RouteType, TourActivity } from "./tour";

export interface TourSourceLink {
  source: TourSource;
  url: string;
  fetchedAt: string;
}

/** The same tour as another source or route has it: listed with the tour shown, not on its own. */
export interface SameTourLink extends TourSourceLink {
  title: string;
  /** The grade as shown, e.g. "T2–T3". */
  gradeLabel: string | null;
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
  routeType: RouteType;
  /** Only from the first access point to the last. */
  oneWay: boolean;
  grade: { label: string; original: string; rank: number } | null;
  ascentM: number | null;
  descentM: number | null;
  /** Whether the source states ascent and descent, or they are read from its line. */
  climbMethod: ClimbMethod;
  highestPointM: number | null;
  /** The aspects of its slopes (N, NE, …), as the source states them; empty when unknown. */
  aspects: string[];
  /** The node IDs of its access points and points in the order one does the tour; null when not known. */
  waypointOrder: number[] | null;
  /**
   * Where it starts or ends, each with the stops near it and, if MeteoSwiss has one, its
   * local forecast page: its own, or its locality's.
   */
  accessPoints: {
    id: number;
    name: string;
    elevationM: number | null;
    position: LonLat;
    forecastPage: ForecastPage | null;
    stops: TravelStop[];
  }[];
  /** Its summits, passes, huts, crags, waterfalls and high points, where the weather is checked too. */
  points: {
    id: number;
    kind: "summit" | "pass" | "hut" | "crag" | "waterfall" | "high-point";
    name: string;
    elevationM: number | null;
    position: LonLat;
    /** Only the waypoint's own: a village's forecast would be for the valley. */
    forecastPage: ForecastPage | null;
  }[];
  /**
   * Places along its line far from every waypoint, `km` from its start: they count in the
   * weather rating but aren't waypoints.
   */
  routePoints: { id: number; km: number; elevationM: number | null }[];
}
