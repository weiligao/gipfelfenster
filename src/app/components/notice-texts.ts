import { formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Inside } from "@/lib/notices/crossing";

/** "von Kilometer 1.2 bis 3.4, bei Kilometer 5" */
export function kilometers(parts: readonly Inside[], messages: Messages): string {
  const text = messages.closures;
  const km = (value: number) => formatNumber(Math.round(value * 10) / 10, messages.intlLocale);
  const joined: Inside[] = [];
  for (const { fromKm, toKm } of parts.toSorted((a, b) => a.fromKm - b.fromKm)) {
    const last = joined.at(-1);
    // Parts that follow one another read as one.
    if (last && fromKm - last.toKm < 0.1) {
      last.toKm = Math.max(last.toKm, toKm);
    } else {
      joined.push({ fromKm, toKm });
    }
  }
  return joined
    .map(({ fromKm, toKm }) => {
      const [from, to] = [km(fromKm), km(toKm)];
      // Under 100 m both can round to the same.
      return from === to ? fill(text.place, { at: from }) : fill(text.stretch, { from, to });
    })
    .join(", ");
}
