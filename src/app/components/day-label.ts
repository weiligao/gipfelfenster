import { formatDay } from "@/lib/format";
import type { Messages } from "@/lib/i18n";
import { nextDay } from "@/lib/tour-search";

/** "Heute, Di., 15.12.", "Morgen, …", then the day alone. */
export function dayLabel(date: string, today: string, messages: Messages): string {
  const day = formatDay(date, messages.intlLocale);
  if (date === today) {
    return `${messages.filters.today}, ${day}`;
  }
  return date === nextDay(today) ? `${messages.filters.tomorrow}, ${day}` : day;
}
