import { APP_URL } from "@/lib/app-url";
import sitemap from "@/app/sitemap";
import { describe, expect, it } from "vitest";

describe("sitemap", () => {
  it("lists the home page and the explanations, and leaves out the pages that are not indexed", () => {
    const urls = sitemap().map((entry) => entry.url);
    const inEnglish = [`${APP_URL}/en`, `${APP_URL}/en/berechnungen`, `${APP_URL}/en/mcp`];
    const inGerman = [APP_URL, `${APP_URL}/berechnungen`, `${APP_URL}/mcp`];
    expect(new Set(urls)).toEqual(new Set([...inGerman, ...inEnglish]));
    expect(urls).not.toContain(`${APP_URL}/privacy`);
  });

  it("links each page's languages", () => {
    expect(sitemap()[1]?.alternates?.languages).toEqual({
      "de-CH": APP_URL,
      en: `${APP_URL}/en`,
      "x-default": APP_URL,
    });
  });
});
