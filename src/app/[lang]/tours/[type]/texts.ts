import type { TourActivity } from "@/lib/tours/tour";

/** What Gipfelfenster shows for a tour type; each is explained on the calculations page. */
export type Check =
  | "travel"
  | "thunderstorm"
  | "precipitation"
  | "gusts"
  | "windChill"
  | "heat"
  | "fog"
  | "snowDepth"
  | "wetGround"
  | "coldSpell"
  | "avalanche"
  | "closures"
  | "firing"
  | "wildlife";

/** The texts of the tour types' pages in one language. */
export interface TourTypeTexts {
  /** The heading; `{name}` is the type's name in the plural. */
  title: string;
  /** `intro` is the first paragraph and the description in search results, so at most 160 characters. */
  types: Record<TourActivity, { intro: string; more: string }>;
  search: string;
  gradesTitle: string;
  /** Where the type has no grades. */
  countTitle: string;
  total: string;
  tours: string;
  tour: string;
  ungraded: string;
  checksTitle: string;
  checksIntro: string;
  checks: Record<Check, string>;
}
