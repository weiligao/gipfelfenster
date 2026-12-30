import type { Locale } from ".";

/**
 * The languages of the pages and their addresses. German has none in the address ("/tour/1"), the others come first
 * ("/en/tour/1"). The pages are all in src/app/[lang]/; next.config.ts serves the German ones from there.
 */

export const DEFAULT_LOCALE = "de" satisfies Locale;

/** The languages with pages, in the menu's order; any other answers 404. */
export const PUBLIC_LOCALES: readonly Locale[] = ["de", "fr", "it", "en"];

/** What each language calls itself. */
export const LANGUAGE_NAMES: Record<Locale, string> = {
  de: "Deutsch",
  fr: "Français",
  it: "Italiano",
  en: "English",
};

export const findLocale = (value: string | null | undefined, locales = PUBLIC_LOCALES): Locale | undefined =>
  locales.find((locale) => locale === value);

/** The language of a page's address. */
export const localeOfPath = (path: string): Locale => findLocale(/^\/([^/?#]*)/.exec(path)?.[1]) ?? DEFAULT_LOCALE;

/** The address of `path` (German, with its query, e.g. "/?activity=hike") in a language. */
export function localePath(locale: Locale, path: string): string {
  if (locale === DEFAULT_LOCALE) {
    return path;
  }
  return `/${locale}${path.replace(/^\/(?=$|[?#])/, "")}`;
}

/** The address of an API route that answers with text, for a language; a German one names none. `path` may have a query. */
export const apiPath = (locale: Locale, path: string): string =>
  locale === DEFAULT_LOCALE ? path : `${path}${path.includes("?") ? "&" : "?"}lang=${locale}`;

/** The language such an address asks for. */
export const apiLocale = (params: URLSearchParams): Locale => findLocale(params.get("lang")) ?? DEFAULT_LOCALE;

/** A pathname without its language; also without "/de", which the server sees where the visitor sees none. */
export function withoutLocale(pathname: string, locales = PUBLIC_LOCALES): string {
  const [, first] = pathname.split("/");
  return findLocale(first, locales) ? pathname.slice(1 + (first?.length ?? 0)) || "/" : pathname;
}
