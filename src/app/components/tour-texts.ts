import { formatMeters, formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { OtherRoute, RemoteEnd, TourSummary, TripHalf } from "@/lib/tours/summary";
import { UNKNOWN_DAYS } from "@/lib/tour-search";
import { isClimb } from "@/lib/tours/tour";

/** "1 Tag", "2 Tage", "1–2 Tage"; "Nicht angegeben" without any. */
export function daysLabel(days: readonly number[], messages: Messages): string {
  if (days.length === 0) {
    return messages.tour.unknownDays;
  }
  const [min, max] = [Math.min(...days), Math.max(...days)];
  if (max === 1) {
    return messages.tour.oneDay;
  }
  return fill(messages.tour.days, { days: min === max ? max : `${min}–${max}` });
}

/** The filter chip for one number of days. */
export function daysChoice(count: number, messages: Messages): string {
  return daysLabel(count === UNKNOWN_DAYS ? [] : [count], messages);
}

/** That a tour can take several days, e.g. "1–2 Tage"; null for the others. */
export function severalDays(days: readonly number[], messages: Messages): string | null {
  return days.some((count) => count > 1) ? daysLabel(days, messages) : null;
}

export function remoteEnd({ name, stopM, untimed }: RemoteEnd, messages: Messages): string {
  const text = messages.tour.ends;
  if (untimed) {
    return fill(text.untimed, { stop: untimed.name });
  }
  return stopM === null
    ? fill(text.remoteFar, { name })
    : fill(text.remote, { name, distance: formatNumber(stopM / 1000, messages.intlLocale) });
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

/** Why a tour has no travel time: its ends without a stop or that aren't known, else that there is no connection. */
export function noTravelReason(
  { remoteEnds, unknownEnd }: Pick<TourSummary, "remoteEnds" | "unknownEnd">,
  messages: Messages,
): string {
  const text = messages.tour.ends;
  const ends = [...remoteEnds.map((end) => remoteEnd(end, messages)), ...(unknownEnd ? [text[unknownEnd]] : [])];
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
