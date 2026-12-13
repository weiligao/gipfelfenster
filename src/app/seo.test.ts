import { metadata as legalMetadata } from "@/app/legal/page";
import { metadata as privacyMetadata } from "@/app/privacy/page";
import { pageMetadata, siteMetadata } from "@/app/seo";
import type { Metadata } from "next";
import { describe, expect, it } from "vitest";

// Next inherits `alternates` and `openGraph` from the root layout when a page leaves
// them out, so a page without its own would claim to be a copy of the home page.
describe.each([
  ["/privacy", privacyMetadata],
  ["/legal", legalMetadata],
] as [string, Metadata][])("metadata of %s", (path, metadata) => {
  it("has its own canonical and Open Graph URL and keeps the shared image", () => {
    expect(metadata.alternates?.canonical).toBe(path);
    expect(metadata.openGraph?.url).toBe(path);
    expect(metadata.openGraph?.images).toEqual([expect.objectContaining({ url: "/og-image.png" })]);
  });

  it("is not indexed", () => {
    expect(metadata.robots).toEqual({ index: false });
  });
});

describe("pageMetadata", () => {
  it("uses the page title and description for Open Graph", () => {
    const metadata = pageMetadata({ path: "/x", title: "Titel", description: "Beschreibung" });
    expect(metadata.openGraph).toMatchObject({
      title: "Titel",
      description: "Beschreibung",
      siteName: "Gipfelfenster",
    });
  });

  it("sets noindex only when asked", () => {
    expect(pageMetadata({ path: "/x", title: "T", description: "D" }).robots).toBeUndefined();
  });
});

describe("siteMetadata", () => {
  it("makes the home page the canonical URL of every search", () => {
    expect(siteMetadata().alternates?.canonical).toBe("/");
  });

  it("shows the preview image in link previews", () => {
    expect(siteMetadata().openGraph?.images).toEqual([expect.objectContaining({ url: "/og-image.png" })]);
    expect(siteMetadata().twitter).toMatchObject({ card: "summary_large_image", images: ["/og-image.png"] });
  });
});
