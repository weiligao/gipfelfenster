import { expect, test as base } from "@playwright/test";
import { sampleDay } from "./sample-day";

/**
 * The `test` every spec uses: no request of a page leaves this machine. swisstopo's map tiles
 * are blocked, and a request to any other third party fails the test. It covers the test's own
 * pages (`page`, `context`), not a context made with `browser.newContext()`. A `page.route` in a
 * spec goes first, so `map.spec.ts` can answer the tiles itself.
 *
 * The intro of a first visit stays closed, as it covers the page, except with `test.use({ firstVisit: true })`.
 *
 * `today` is the app server's day (`start.ts`), not the real one.
 */
export const test = base.extend<
  { blockThirdParties: undefined; firstVisit: boolean; closeIntro: undefined },
  { today: string }
>({
  today: [async ({}, run) => run(await sampleDay()), { scope: "worker" }],
  firstVisit: [false, { option: true }],
  closeIntro: [
    async ({ context, firstVisit }, run) => {
      if (!firstVisit) {
        await context.addInitScript(() => localStorage.setItem("intro", "seen"));
      }
      await run(undefined);
    },
    { auto: true },
  ],
  blockThirdParties: [
    async ({ context }, run) => {
      const thirdParty: string[] = [];
      await context.route(/^https?:\/\/(?!localhost[:/])/, (route) => {
        const url = route.request().url();
        if (new URL(url).hostname !== "wmts.geo.admin.ch") {
          thirdParty.push(url);
        }
        return route.abort();
      });
      await run(undefined);
      expect(thirdParty, "requests to third parties").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
