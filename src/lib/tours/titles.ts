import type { Locale } from "../i18n";

/** A source's titles in other languages than the one it is listed with. */
export type Titles = Partial<Record<Locale, string>>;

/** A title as it is shown, and its language. */
export interface ShownTitle {
  title: string;
  lang: string;
}

/** `lang` of names whose language the source doesn't say, such as SchweizMobil's routes. */
export const UNKNOWN_LANGUAGE = "und";

/** The titles besides `own`; null when there are none, as for most tours. */
export function otherTitles(titles: Record<string, string | null | undefined>, own: string): Titles | null {
  const others = Object.entries(titles).filter(([lang, title]) => lang !== own && title);
  return others.length > 0 ? Object.fromEntries(others) : null;
}

interface Titled extends ShownTitle {
  titles: Titles | null;
}

/** The title in a language, if it is another than the source's own. */
export function titleIn({ title, lang, titles }: Titled, locale: Locale): ShownTitle | undefined {
  const translated = lang === locale ? undefined : titles?.[locale];
  return translated === undefined || translated === title ? undefined : { title: translated, lang: locale };
}

/** What is shown: the title in the visitor's language (`inLanguage`), or else the source's own. */
export const shownTitle = ({ title, lang, shown }: Titled & { shown?: ShownTitle }): ShownTitle =>
  shown ?? { title, lang };

/** The title shown in a language, for a tour that isn't loaded with the others. */
export const titleFor = (tour: Titled, locale: Locale): string => (titleIn(tour, locale) ?? tour).title;
