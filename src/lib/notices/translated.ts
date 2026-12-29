import type { Locale } from "../i18n";

/**
 * A notice's words or link in each language. Notices stored before French and Italian were imported lack those until the
 * next daily run.
 */
export type Translated<T> = Record<"de" | "en", T> & Partial<Record<Locale, T>>;

/** In the page's language, or else in German. */
export const inLanguage = <T>(translated: Translated<T>, locale: Locale): T => translated[locale] ?? translated.de;
