"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { withoutQuery } from "@/lib/url";

/**
 * Vercel Analytics and Speed Insights, sending only the page's path: the query holds the
 * user's filters, which stay out of the statistics (see the privacy page).
 */
export function VercelInsights() {
  return (
    <>
      <Analytics beforeSend={(event) => ({ ...event, url: withoutQuery(event.url) })} />
      <SpeedInsights beforeSend={(event) => ({ ...event, url: withoutQuery(event.url) })} />
    </>
  );
}
