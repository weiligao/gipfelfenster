import type { MetadataRoute } from "next";
import { APP_URL } from "@/lib/app-url";
import { localePath, PUBLIC_LOCALES } from "@/lib/i18n/locales";
import { languageAlternates } from "./seo";

const PAGES = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/berechnungen", changeFrequency: "monthly", priority: 0.5 },
  { path: "/mcp", changeFrequency: "monthly", priority: 0.5 },
] as const;

const absolute = (path: string) => (path === "/" ? APP_URL : `${APP_URL}${path}`);

/**
 * The home page and the explanations, in every language: the privacy and legal pages are not indexed, and searches
 * live in the URL.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.flatMap(({ path, ...page }) => {
    const alternates = languageAlternates(path);
    const languages =
      alternates && Object.fromEntries(Object.entries(alternates).map(([key, value]) => [key, absolute(value)]));
    return PUBLIC_LOCALES.map((locale) => ({
      url: absolute(localePath(locale, path)),
      ...page,
      ...(languages && { alternates: { languages } }),
    }));
  });
}
