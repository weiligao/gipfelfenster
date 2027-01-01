import { existsSync } from "node:fs";
import { generateMetadata as legalMetadata } from "@/app/[lang]/legal/page";
import { generateMetadata as privacyMetadata } from "@/app/[lang]/privacy/page";
import { languageAlternates, pageMetadata, siteJsonLd, siteMetadata } from "@/app/seo";
import { getMessages } from "@/lib/i18n";
import { PUBLIC_LOCALES } from "@/lib/i18n/locale";
import type { Metadata } from "next";
import { describe, expect, it, vi } from "vitest";

// Next's compiler fills this module in.
vi.mock("next/root-params", () => ({ lang: () => Promise.resolve("de") }));

// Next inherits `alternates` and `openGraph` from the root layout when a page leaves
// them out, so a page without its own would claim to be a copy of the home page.
describe.each([
  ["/privacy", privacyMetadata],
  ["/legal", legalMetadata],
] as [string, () => Promise<Metadata>][])("metadata of %s", (path, generate) => {
  it("has its own canonical and Open Graph URL and keeps the shared image", async () => {
    const metadata = await generate();
    expect(metadata.alternates?.canonical).toBe(path);
    expect(metadata.openGraph?.url).toBe(path);
    expect(metadata.openGraph?.images).toEqual([
      expect.objectContaining({ url: expect.stringMatching(/^\/og-image-de\.png\?v=\d+$/) }),
    ]);
  });

  it("is not indexed and names no other languages", async () => {
    const metadata = await generate();
    expect(metadata.robots).toEqual({ index: false });
    expect(metadata.alternates?.languages).toBeUndefined();
  });
});

describe("pageMetadata", () => {
  it("uses the page title and description for Open Graph", () => {
    const metadata = pageMetadata({ locale: "de", path: "/x", title: "Titel", description: "Beschreibung" });
    expect(metadata.openGraph).toMatchObject({
      title: "Titel",
      description: "Beschreibung",
      siteName: "Gipfelfenster",
    });
  });

  it("sets noindex only when asked", () => {
    expect(pageMetadata({ locale: "de", path: "/x", title: "T", description: "D" }).robots).toBeUndefined();
  });
});

describe("another language", () => {
  it("has its own canonical address, Open Graph language and structured data", () => {
    const metadata = pageMetadata({ locale: "en", path: "/mcp", title: "T", description: "D" });
    expect(metadata.alternates?.canonical).toBe("/en/mcp");
    expect(metadata.openGraph).toMatchObject({ url: "/en/mcp", locale: "en_US" });
    expect(siteMetadata("en").alternates?.canonical).toBe("/en");
    expect(siteJsonLd("en")).toMatchObject({ url: "https://gipfelfenster.vercel.app/en", inLanguage: "en-US" });
    expect(siteJsonLd("de").url).toBe("https://gipfelfenster.vercel.app");
  });

  it("is linked for search engines, with German for everyone else, once there is more than one", () => {
    expect(languageAlternates("/mcp", ["de", "en"])).toEqual({ "de-CH": "/mcp", en: "/en/mcp", "x-default": "/mcp" });
    expect(languageAlternates("/mcp", ["de"])).toBeUndefined();
  });
});

describe("siteMetadata", () => {
  it("makes the home page the canonical URL of every search", () => {
    expect(siteMetadata("de").alternates?.canonical).toBe("/");
  });

  // Google cuts off longer ones. A title's end is only the site's name.
  it.each(PUBLIC_LOCALES)("has a title and a description that search results show: %s", (locale) => {
    const { title, description } = getMessages(locale).meta;
    expect(title).toMatch(/ — Gipfelfenster$/);
    expect(title.replace(" — Gipfelfenster", "").length).toBeLessThanOrEqual(60);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it("shows the preview image in link previews", () => {
    expect(siteMetadata("de").openGraph?.images).toEqual([
      expect.objectContaining({ url: expect.stringMatching(/^\/og-image-de\.png\?v=\d+$/) }),
    ]);
    expect(siteMetadata("de").twitter).toMatchObject({
      card: "summary_large_image",
      images: [expect.stringMatching(/^\/og-image-de\.png\?v=\d+$/)],
    });
  });

  it.each(PUBLIC_LOCALES)("has a preview image in the page's language: %s", (locale) => {
    const image = expect.stringMatching(new RegExp(`^/og-image-${locale}\\.png\\?`));
    expect(siteMetadata(locale).openGraph?.images).toEqual([expect.objectContaining({ url: image })]);
    expect(siteMetadata(locale).twitter?.images).toEqual([image]);
    expect(existsSync(`public/og-image-${locale}.png`)).toBe(true);
  });
});
