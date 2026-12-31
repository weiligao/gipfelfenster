import { ACTIVITY_PROFILES, mayRateNothing } from "../activities";
import type { TourSummary, Variant } from "./summary";

/** A favorite on one day of the forecast, whatever the filters say. */
export interface FavoriteDay
  extends
    Pick<Variant, "activity" | "travel" | "remoteEnds" | "unknownEnd" | "weather">,
    Pick<TourSummary, "closures" | "firing"> {
  /** YYYY-MM-DD */
  date: string;
  withTravel: boolean;
  withWeather: boolean;
  /** For an activity the avalanche danger applies to: true on a day without a bulletin, whose conditions leave it out. */
  isDangerUnknown: boolean;
}

export interface FavoriteTour extends Pick<
  TourSummary,
  "id" | "activity" | "title" | "lang" | "site" | "grade" | "ascentM" | "descentM" | "climbNote"
> {
  days: FavoriteDay[];
}

export type FavoriteSort = "day" | "name";

export const hasStops = ({ remoteEnds, unknownEnd }: Pick<FavoriteDay, "remoteEnds" | "unknownEnd">): boolean =>
  remoteEnds.length === 0 && unknownEnd === null;

/** The day of a summary, with the ratings alone of its weather: the page shows no waypoints. */
export function favoriteDay(
  { activity, travel, remoteEnds, unknownEnd, weather, closures, firing }: TourSummary,
  day: Pick<FavoriteDay, "date" | "withTravel" | "withWeather"> & { withBulletin: boolean },
): FavoriteDay {
  const { withBulletin, ...shown } = day;
  return {
    ...shown,
    activity,
    travel: travel && { minutes: travel.minutes },
    remoteEnds,
    unknownEnd,
    weather: weather && {
      ...weather,
      value: { weather: weather.value.weather, conditions: weather.value.conditions, snowCm: weather.value.snowCm },
    },
    closures,
    firing,
    isDangerUnknown: !!ACTIVITY_PROFILES[activity].avalanche && !withBulletin,
  };
}

/** Rated good for the weather and the conditions, as the list does by default, and with a connection if it has stops. */
function isGood(day: FavoriteDay): boolean {
  const { weather = null, conditions = null } = day.weather?.value ?? {};
  // Nothing to rate on a cross-country trail, or on a winter hiking trail without a bulletin.
  const conditionsFit = conditions ? conditions.rating === "good" : mayRateNothing(ACTIVITY_PROFILES[day.activity]);
  const isReached = day.travel !== null || !day.withTravel || !hasStops(day);
  return weather?.rating === "good" && conditionsFit && isReached;
}

/** By name, or first those whose next good day comes soonest and last those without one. */
export function sortFavorites(tours: readonly FavoriteTour[], sort: FavoriteSort): FavoriteTour[] {
  const next = ({ days }: FavoriteTour) => {
    const index = days.findIndex(isGood);
    return index === -1 ? days.length : index;
  };
  return tours.toSorted(
    (a, b) => (sort === "day" ? next(a) - next(b) : 0) || a.title.localeCompare(b.title, "de") || a.id - b.id,
  );
}
