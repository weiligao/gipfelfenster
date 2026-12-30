"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { BARRIER_FREE_PARAM, RANGE_PARAMS, TEXT_PARAM } from "@/lib/tour-search";

/**
 * Vercel's anonymous statistics send the page's address: without the text searched for, which can hold anything, also in the address to go back to after
 * signing in, without the tour to mark then, and without the barrier-free filter, which can hint at someone's health. */
function withoutPrivate<Event extends { url: string }>(event: Event): Event {
  const url = new URL(event.url);
  const { min, max } = RANGE_PARAMS.barrierFree;
  for (const name of [TEXT_PARAM, "next", "favorite", BARRIER_FREE_PARAM, min, max]) {
    url.searchParams.delete(name);
  }
  return { ...event, url: url.href };
}

export function Statistics() {
  return (
    <>
      <Analytics beforeSend={withoutPrivate} />
      <SpeedInsights beforeSend={withoutPrivate} />
    </>
  );
}
