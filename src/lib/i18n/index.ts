import { de, type Messages } from "./de";
import { en } from "./en";
import { fr } from "./fr";
import { it } from "./it";

export type { Messages } from "./de";

export type Locale = Messages["locale"];

const MESSAGES: Record<Locale, Messages> = { de, en, fr, it };

/** The UI text for a locale. */
export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale];
}

/** Fills "{name}" placeholders, e.g. fill("{count} Touren", { count: 3 }). */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
