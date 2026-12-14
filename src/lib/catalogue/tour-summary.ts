import type { Sourced } from "../sourced";
import type { TourTravel } from "../travel/tour-day";
import type { RouteType, TourActivity } from "./camptocamp";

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
  /** The tour's travel that day; null without travel times for the date. */
  travel: TourTravel | null;
}

export interface TourResults {
  /** Tours matching the search. */
  total: number;
  /** Tours of the chosen activity in the catalogue, with or without the filters. */
  available: number;
  /** The page shown, from 1: the one asked for, or the last if there are fewer. */
  page: number;
  /** Pages of PAGE_SIZE tours the results fill (at least 1). */
  pages: number;
  /** The tours on this page. */
  tours: TourSummary[];
}
