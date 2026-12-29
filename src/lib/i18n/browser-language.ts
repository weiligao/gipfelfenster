import type { Locale } from ".";
import { findLocale, PUBLIC_LOCALES } from "./locale";

/**
 * The site language a browser prefers (navigator.languages, most preferred first): the first
 * entry that has pages decides, whatever its region. Null if none has. Only read in the
 * browser, never stored or sent.
 */
export function preferredSiteLanguage(languages: readonly string[], locales = PUBLIC_LOCALES): Locale | null {
  return languages.map((tag) => findLocale(tag.toLowerCase().split("-")[0], locales)).find(Boolean) ?? null;
}

/**
 * localStorage key: set once the visitor has dismissed the "also in your language" bar or used
 * the language menu, so the bar isn't offered again. Its value is always "dismissed". The same
 * as UtoTouren's; the privacy page names it.
 */
const LANGUAGE_SUGGESTION_KEY = "language-suggestion";

export function rememberLanguageChoice(): void {
  try {
    localStorage.setItem(LANGUAGE_SUGGESTION_KEY, "dismissed");
  } catch {
    // Storage blocked or full: not remembered, the bar may show again.
  }
}

export function hasChosenLanguage(): boolean {
  try {
    return localStorage.getItem(LANGUAGE_SUGGESTION_KEY) !== null;
  } catch {
    // Storage blocked by the browser: nothing remembered.
    return false;
  }
}
