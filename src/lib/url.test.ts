import { describe, expect, it } from "vitest";
import { withoutQuery } from "./url";

describe("withoutQuery", () => {
  it.each([
    ["https://gipfelfenster.vercel.app/?activity=snowshoeing&travelMax=4", "https://gipfelfenster.vercel.app/"],
    ["https://gipfelfenster.vercel.app/privacy#rights", "https://gipfelfenster.vercel.app/privacy"],
    ["https://gipfelfenster.vercel.app/legal", "https://gipfelfenster.vercel.app/legal"],
  ])("%s → %s", (url, expected) => {
    expect(withoutQuery(url)).toBe(expected);
  });
});
