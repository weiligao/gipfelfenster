import type { MetadataRoute } from "next";
import { APP_URL } from "@/app/seo";

/**
 * The sort links and "show more" are real links, so every sort, order and page of every
 * search is a URL a crawler can follow, each rendered per request. The canonical "/" keeps
 * them out of the index but doesn't stop the crawling; these rules do. `*` is supported by
 * Google and Bing; crawlers that ignore it ignore these rules.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/*?*sort=", "/*?*order=", "/*?*page="] },
    sitemap: `${APP_URL}/sitemap.xml`,
  };
}
