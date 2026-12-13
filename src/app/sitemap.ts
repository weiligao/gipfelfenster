import type { MetadataRoute } from "next";
import { APP_URL } from "@/app/seo";

/** The home page only: the privacy and legal pages are not indexed, and searches live in its URL. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: APP_URL, changeFrequency: "weekly", priority: 1 }];
}
