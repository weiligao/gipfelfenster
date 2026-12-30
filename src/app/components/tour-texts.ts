import { ACTIVITY_PROFILES, ratesOnlyAvalanche } from "@/lib/activities";
import { formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import { wordsOf } from "@/lib/search-words";
import type { TourSearch } from "@/lib/tour-search";
import type { LeftOutBy, OtherRoute, RemoteEnd, TourSummary, TripHalf } from "@/lib/tours/summary";
import { isClimb, type TourActivity } from "@/lib/tours/tour";

/** Beside the link to its website, where it has one. */
export function remoteEnd({ name, untimed, website }: RemoteEnd, messages: Messages): string {
  const text = messages.tour.ends;
  if (!untimed) {
    return fill(text.remote, { name });
  }
  return fill(website ? text.untimedLinked : text.untimed, { stop: untimed.name });
}

/** Which filters leave a tour out: "Wetter, Reisezeit". */
export function leftOutText(filters: readonly LeftOutBy[], messages: Messages): string {
  return filters
    .map((filter) =>
      filter === "connection" || filter === "reports" ? messages.results.leftOutBy[filter] : messages.filters[filter],
    )
    .join(", ");
}

/** Why the list or the map is empty: a search by name looks at all tours, whatever the filters say. */
export function noTours({ text }: Pick<TourSearch, "text">, messages: Messages): string {
  return wordsOf(text).length > 0 ? messages.results.noneNamed : messages.results.none;
}

/** Why there is no way to a tour's start, or none home from its end. */
export function missingJourney(
  end: "start" | "end",
  { remote, isKnown, hasTimes }: TripHalf,
  messages: Messages,
): string {
  if (!isKnown) {
    return messages.tour.ends[end];
  }
  if (remote) {
    return remoteEnd(remote, messages);
  }
  return hasTimes ? messages.tour.noConnection : messages.tourPage.noTravel;
}

/** Why a tour has no travel time, without links: its ends without a stop or that aren't known, else that there is no connection. */
export function noTravelReason(
  { remoteEnds, unknownEnd }: Pick<TourSummary, "remoteEnds" | "unknownEnd">,
  messages: Messages,
): string {
  const text = messages.tour.ends;
  const ends = [
    ...remoteEnds.map((end) => remoteEnd({ ...end, website: null }, messages)),
    ...(unknownEnd ? [text[unknownEnd]] : []),
  ];
  return ends.length > 0 ? ends.join("; ") : messages.tour.noConnection;
}

/** The heading of a tour's variants, or of the other climbs at the same place. */
export function moreRoutesHeading({ activity }: Pick<TourSummary, "activity">, messages: Messages): string {
  const { moreRoutes, moreClimbs } = messages.tour.sections;
  return isClimb(activity) ? moreClimbs : moreRoutes;
}

/** What sets another tour apart: its source, and ascent, descent and grade as far as that gives them. */
export function variantFacts({ site, ascentM, descentM, grade }: OtherRoute, messages: Messages): string[] {
  const text = messages.tour;
  const meters = (label: string, value: number | undefined) =>
    value === undefined ? null : `${label} ${formatMeters(value, messages.intlLocale)}`;
  return [
    site,
    meters(text.ascent, ascentM?.value),
    meters(text.descent, descentM?.value),
    grade?.value ?? null,
  ].filter((fact) => fact !== null);
}

/** Why a tour with a forecast has no rating of its conditions. */
export const noConditionsReason = (activity: TourActivity, { tour }: Messages): string =>
  ratesOnlyAvalanche(ACTIVITY_PROFILES[activity]) ? tour.noBulletin : tour.noSnowDepth;
