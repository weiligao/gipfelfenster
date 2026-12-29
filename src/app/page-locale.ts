import { notFound } from "next/navigation";
import { lang } from "next/root-params";
import type { Locale } from "@/lib/i18n";
import { DEFAULT_LOCALE, findLocale } from "@/lib/i18n/locales";

/** The language of the page being rendered. An address whose first part is none, such as "/nothing-here", isn't found. */
export async function pageLocale(): Promise<Locale> {
  return findLocale(await lang()) ?? notFound();
}

/** For what is also around a page that isn't found: German where the address names no language. */
export async function frameLocale(): Promise<Locale> {
  return findLocale(await lang()) ?? DEFAULT_LOCALE;
}
