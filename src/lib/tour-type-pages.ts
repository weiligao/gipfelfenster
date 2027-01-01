import { ACTIVITIES, ACTIVITY_SLUG, gradesOf, parseTourSearch, REMEMBER_PARAM, tourSearchQuery } from "./tour-search";
import type { TourActivity } from "./tours/tour";

/** The last part of a tour type page's address: the search's name of the type, in the plural if it has one. */
function tourTypeSlug(activity: TourActivity): string {
  const slug = ACTIVITY_SLUG[activity];
  return /(tour|hike)$/.test(slug) ? `${slug}s` : slug;
}

export const tourTypePath = (activity: TourActivity): string => `/tours/${tourTypeSlug(activity)}`;

export const findTourType = (slug: string): TourActivity | undefined =>
  ACTIVITIES.find((activity) => tourTypeSlug(activity) === slug);

/** Keeps the filters a visitor has set before: these links would replace them. */
const NOT_REMEMBERED = `&${REMEMBER_PARAM}=no`;

/** The search for a type with its usual filters, as for a visitor who just chose it. */
export const typeSearchPath = (activity: TourActivity): string =>
  `/?activity=${ACTIVITY_SLUG[activity]}${NOT_REMEMBERED}`;

/**
 * The search for every tour of a main grade (its place on the scale, from 1), whatever the weather, the connections and
 * the closures, so that it lists as many as the page counts.
 */
export function gradeSearchPath(activity: TourActivity, place: number): string {
  const search = parseTourSearch({
    activity: ACTIVITY_SLUG[activity],
    weather: "any",
    conditions: "any",
    connection: "any",
    closed: "any",
  });
  // An open end is how the search writes the easiest and the hardest.
  const grade = { min: place > 1 ? place : null, max: place < gradesOf(activity).length ? place : null };
  return `/${tourSearchQuery({ ...search, grade })}${NOT_REMEMBERED}`;
}
