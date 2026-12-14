import type { Sourced } from "../sourced";
import type { TourDay } from "../travel/tour-day";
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
  /** The chosen day by public transport; null without travel times for the date. */
  day: TourDay | null;
}

export interface TourResults {
  /** Tours matching the search, on all pages. */
  total: number;
  /** Tours of the chosen activity in the catalogue, with or without the filters. */
  available: number;
  /** Pages shown: the number asked for, or fewer if that's all the results have. */
  page: number;
  tours: TourSummary[];
}
