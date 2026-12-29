import type { Locale } from ".";

/**
 * The languages of the pages and their addresses. German has none in the address ("/tour/1"), the others come first
 * ("/en/tour/1"). The pages are all in src/app/[lang]/; next.config.ts serves the German ones from there.
 */

export const DEFAULT_LOCALE = "de" satisfies Locale;

/** The languages with pages, in the menu's order; any other answers 404. English has its texts in `en.ts`, but no pages yet. */
export const PUBLIC_LOCALES: readonly Locale[] = ["de"];

/** What each language calls itself. */
export const LANGUAGE_NAMES: Record<Locale, string> = { de: "Deutsch", en: "English" };

export const findLocale = (value: string | null | undefined, locales = PUBLIC_LOCALES): Locale | undefined =>
  locales.find((locale) => locale === value);

/** The address of `path` (German, with its query, e.g. "/?activity=hike") in a language. */
export function localePath(locale: Locale, path: string): string {
  if (locale === DEFAULT_LOCALE) {
    return path;
  }
  return `/${locale}${path.replace(/^\/(?=$|[?#])/, "")}`;
}

/** A pathname without its language; also without "/de", which the server sees where the visitor sees none. */
export function withoutLocale(pathname: string, locales = PUBLIC_LOCALES): string {
  const [, first] = pathname.split("/");
  return findLocale(first, locales) ? pathname.slice(1 + (first?.length ?? 0)) || "/" : pathname;
}

/** The first of the browser's languages ("fr-CH", "de") that has pages. */
export function preferredLocale(languages: readonly string[], locales = PUBLIC_LOCALES): Locale | undefined {
  return languages.map((tag) => findLocale(tag.toLowerCase().split("-")[0], locales)).find(Boolean);
}
