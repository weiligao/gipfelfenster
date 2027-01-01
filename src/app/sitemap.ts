import type { MetadataRoute } from "next";
import { localePath, PUBLIC_LOCALES } from "@/lib/i18n/locale";
import { ACTIVITIES } from "@/lib/tour-search";
import { tourTypePath } from "@/lib/tour-type-pages";
import { absoluteUrl, languageAlternates } from "./seo";

const PAGES: { path: string; changeFrequency: "weekly" | "monthly"; priority: number }[] = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  ...ACTIVITIES.map((activity) => ({
    path: tourTypePath(activity),
    changeFrequency: "monthly" as const,
    priority: 0.8,
  })),
  { path: "/berechnungen", changeFrequency: "monthly", priority: 0.5 },
  { path: "/mcp", changeFrequency: "monthly", priority: 0.5 },
];

/**
 * The home page, the tour types and the explanations, in every language: the privacy and legal pages are not indexed, and searches
 * live in the URL.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.flatMap(({ path, ...page }) => {
    const alternates = languageAlternates(path);
    const languages =
      alternates && Object.fromEntries(Object.entries(alternates).map(([key, value]) => [key, absoluteUrl(value)]));
    return PUBLIC_LOCALES.map((locale) => ({
      url: absoluteUrl(localePath(locale, path)),
      ...page,
      ...(languages && { alternates: { languages } }),
    }));
  });
}
