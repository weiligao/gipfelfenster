import type { Locale } from "../../i18n";

/**
 * SLF's bulletin for one warning region as a PDF, e.g. regionId "2224" (without "CH-"). Always the
 * latest issue, so the page links it only for a day that has a bulletin.
 */
export function bulletinPdfUrl(regionId: string, language: Locale): string {
  return `https://aws.slf.ch/api/bulletin/document/regional/${language}/${encodeURIComponent(regionId)}`;
}
