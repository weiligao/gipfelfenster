import { formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { TourSummary } from "@/lib/tours/summary";

/** "1 Tag", "2 Tage", "1–2 Tage". */
export function daysLabel(days: readonly number[], messages: Messages): string {
  const [min, max] = [Math.min(...days), Math.max(...days)];
  if (max === 1) {
    return messages.tour.oneDay;
  }
  return fill(messages.tour.days, { days: min === max ? max : `${min}–${max}` });
}

/** What sets a tour apart from a day tour by public transport, e.g. "Etappe · 2 Tage"; null for one. */
export function tourNote({ kind, days }: Pick<TourSummary, "kind" | "days">, messages: Messages): string | null {
  const parts = [
    ...(kind === "day" ? [] : [messages.tour.kinds[kind]]),
    ...(Math.max(...days) === 1 ? [] : [daysLabel(days, messages)]),
  ];
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** One line per start or end without a stop near it, and one for an end that isn't known. */
export function endNotes(
  { remoteEnds, unknownEnd }: Pick<TourSummary, "remoteEnds" | "unknownEnd">,
  messages: Messages,
): string[] {
  const text = messages.tour.ends;
  return [
    ...remoteEnds.map(({ name, stopM }) =>
      stopM === null
        ? fill(text.remoteFar, { name })
        : fill(text.remote, { name, distance: formatNumber(stopM / 1000, messages.intlLocale) }),
    ),
    ...(unknownEnd ? [text[unknownEnd]] : []),
  ];
}
