import { de, type Messages } from "./de";
import { en } from "./en";

export type { Messages } from "./de";

export type Locale = "de" | "en";

const MESSAGES: Record<Locale, Messages> = { de, en };

/** The UI text for a locale. */
export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale];
}
