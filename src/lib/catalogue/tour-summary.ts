import type { Sourced } from "../sourced";
import type { RouteType, TourActivity } from "./camptocamp";

/** A stop where a tour starts or ends, with its straight-line distance to the access point. */
export interface TourStop {
  id: string;
  name: string;
  distanceM: Sourced<number>;
}

/** One tour in the result list. Unknown values are null. */
export interface TourSummary {
  id: number;
  activity: TourActivity;
  title: string;
  /** The route on Camptocamp. */
  url: string;
  routeType: RouteType;
  grade: Sourced<{ label: string; original: string }> | null;
  ascentM: Sourced<number> | null;
  descentM: Sourced<number> | null;
  highestPointM: Sourced<number> | null;
  /** Moving time plus the search's buffer, in minutes. */
  duration: Sourced<number> | null;
  stops: TourStop[];
}

export interface TourResults {
  /** Tours matching the search, on all pages. */
  total: number;
  /** The page shown: the one asked for, or the last page if the results have fewer. */
  page: number;
  tours: TourSummary[];
  /** When the catalogue was last imported; null before the first import. */
  catalogueAsOf: string | null;
}
