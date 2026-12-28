import type { MetadataRoute } from "next";
import { APP_URL } from "@/lib/app-url";

/** The home page and the explanations: the privacy and legal pages are not indexed, and searches live in the URL. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: APP_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${APP_URL}/berechnungen`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${APP_URL}/mcp`, changeFrequency: "monthly", priority: 0.5 },
  ];
}
