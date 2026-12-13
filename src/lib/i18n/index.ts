import { de, type Messages } from "./de";
import { en } from "./en";

export type { Messages } from "./de";

export type Locale = "de" | "en";

const MESSAGES: Record<Locale, Messages> = { de, en };

/** The UI text for a locale. */
export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale];
}

/** Fills "{name}" placeholders, e.g. fill("{count} Touren", { count: 3 }). */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
