import { formatMeters, formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { OtherRoute, RemoteEnd, TourSummary, TripHalf } from "@/lib/tours/summary";
import { isClimb } from "@/lib/tours/tour";

/** "1 Tag", "2 Tage", "1–2 Tage". */
export function daysLabel(days: readonly number[], messages: Messages): string {
  const [min, max] = [Math.min(...days), Math.max(...days)];
  if (max === 1) {
    return messages.tour.oneDay;
  }
  return fill(messages.tour.days, { days: min === max ? max : `${min}–${max}` });
}

/** What a title doesn't say: a stage, or several days, e.g. "Etappe · 2 Tage"; null for other tours. */
export function tourNote({ kind, days }: Pick<TourSummary, "kind" | "days">, messages: Messages): string | null {
  const parts = [
    ...(kind === "stage" ? [messages.tour.kinds.stage] : []),
    ...(Math.max(...days) === 1 ? [] : [daysLabel(days, messages)]),
  ];
  return parts.length > 0 ? parts.join(" · ") : null;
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
