import { describe, expect, it } from "vitest";
import type { Locale } from ".";
import { preferredSiteLanguage } from "./browser-language";

const BOTH: Locale[] = ["de", "en"];

describe("preferredSiteLanguage", () => {
  it("follows the first entry that has pages, whatever its case and region", () => {
    expect(preferredSiteLanguage(["rm-CH", "EN-gb", "de"], BOTH)).toBe("en");
    expect(preferredSiteLanguage(["De-AT", "en"], BOTH)).toBe("de");
  });

  it("is null without one", () => {
    expect(preferredSiteLanguage(["ja"], BOTH)).toBeNull();
    expect(preferredSiteLanguage([], BOTH)).toBeNull();
    expect(preferredSiteLanguage(["en"], ["de"])).toBeNull();
  });
});
