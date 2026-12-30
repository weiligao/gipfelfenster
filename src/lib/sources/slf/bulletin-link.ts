import type { Locale } from "../../i18n";

/** SLF's page with the bulletin's map, by language. */
export const BULLETIN_PAGE: Record<Locale, string> = {
  de: "https://www.slf.ch/de/lawinenbulletin-und-schneesituation/",
  en: "https://www.slf.ch/en/avalanche-bulletin-and-snow-situation/",
  fr: "https://www.slf.ch/fr/bulletin-davalanches-et-situation-nivologique/",
  it: "https://www.slf.ch/it/bollettino-valanghe-e-situazione-nivologica/",
};

/**
 * SLF's bulletin for one warning region as a PDF, e.g. regionId "2224" (without "CH-"). Always the
 * latest issue, so the page links it only for a day that has a bulletin.
 */
export function bulletinPdfUrl(regionId: string, language: Locale): string {
  return `https://aws.slf.ch/api/bulletin/document/regional/${language}/${encodeURIComponent(regionId)}`;
}
