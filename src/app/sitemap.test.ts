import { APP_URL } from "@/app/seo";
import sitemap from "@/app/sitemap";
import { describe, expect, it } from "vitest";

describe("sitemap", () => {
  it("lists the home page and the explanation, and leaves out the pages that are not indexed", () => {
    const urls = sitemap().map((entry) => entry.url);
    expect(urls).toEqual([APP_URL, `${APP_URL}/berechnungen`]);
    expect(urls).not.toContain(`${APP_URL}/privacy`);
  });
});
