"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { TEXT_PARAM } from "@/lib/tour-search";

/**
 * Vercel's anonymous statistics send the page's address: without the text searched for, which can hold anything, also in the address to go back to after
 * signing in, and without the tour to mark then. */
function withoutText<Event extends { url: string }>(event: Event): Event {
  const url = new URL(event.url);
  url.searchParams.delete(TEXT_PARAM);
  url.searchParams.delete("next");
  url.searchParams.delete("favorite");
  return { ...event, url: url.href };
}

export function Statistics() {
  return (
    <>
      <Analytics beforeSend={withoutText} />
      <SpeedInsights beforeSend={withoutText} />
    </>
  );
}
