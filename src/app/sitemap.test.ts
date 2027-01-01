import { APP_URL } from "@/lib/app-url";
import sitemap from "@/app/sitemap";
import { ACTIVITIES } from "@/lib/tour-search";
import { tourTypePath } from "@/lib/tour-type-pages";
import { describe, expect, it } from "vitest";

describe("sitemap", () => {
  it("lists the home page, the tour types and the explanations, and leaves out the pages that are not indexed", () => {
    const urls = sitemap().map((entry) => entry.url);
    const homes = [APP_URL, `${APP_URL}/fr`, `${APP_URL}/it`, `${APP_URL}/en`];
    expect(new Set(urls)).toEqual(
      new Set(
        homes.flatMap((home) => [
          home,
          ...ACTIVITIES.map((activity) => home + tourTypePath(activity)),
          `${home}/berechnungen`,
          `${home}/mcp`,
        ]),
      ),
    );
    expect(urls).not.toContain(`${APP_URL}/privacy`);
  });

  it("links each page's languages", () => {
    expect(sitemap()[1]?.alternates?.languages).toEqual({
      "de-CH": APP_URL,
      fr: `${APP_URL}/fr`,
      it: `${APP_URL}/it`,
      en: `${APP_URL}/en`,
      "x-default": APP_URL,
    });
  });
});
