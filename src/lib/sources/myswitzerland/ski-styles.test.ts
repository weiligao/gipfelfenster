import { describe, expect, it } from "vitest";
import page from "./fixtures/cross-country-trails.json";
import { parseSkiStyles } from "./ski-styles";

describe("parseSkiStyles", () => {
  it("reads the styles of real trails by SchweizMobil's number", () => {
    const { pages, styles } = parseSkiStyles(page);
    expect(pages).toBe(1);
    expect(Object.fromEntries(styles)).toEqual({ 435: ["classic"], 436: ["skating"], 471: ["classic", "skating"] });
  });

  it("has none for a trail without them, and throws on one it doesn't know", () => {
    const trail = (classification: unknown[]) => ({
      meta: page.meta,
      data: [{ switzerlandMobility: { route: 1 }, classification }],
    });
    const styles = (name: string) => trail([{ name: "routetypescrosscountryskiing", values: [{ name }] }]);
    expect(parseSkiStyles(trail([])).styles).toEqual([["1", []]]);
    expect(() => parseSkiStyles(styles("biathlon"))).toThrow();
  });
});
