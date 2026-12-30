import { expect, it } from "vitest";
import { websiteUrl } from "./links";
import { SKI_CENTER_WEBSITES } from "./ski-centers";

it("has web pages by trail number, none of SchweizMobil's or a tour portal's", () => {
  for (const [number, url] of Object.entries(SKI_CENTER_WEBSITES)) {
    expect(number).toMatch(/^\d{3}$/);
    expect(websiteUrl(url)).toBe(url);
    expect(url).not.toMatch(/schweizmobil|bergfex|outdooractive/);
  }
});
