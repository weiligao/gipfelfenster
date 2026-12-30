import { describe, expect, it } from "vitest";
import { safeNextPath } from "./next-path";

describe("safeNextPath", () => {
  it("keeps paths on this site, with their query", () => {
    expect(safeNextPath("/en/account")).toBe("/en/account");
    expect(safeNextPath("/?favorites=1&types=Sk")).toBe("/?favorites=1&types=Sk");
    expect(safeNextPath("/mcp#setup")).toBe("/mcp#setup");
  });

  it("returns the path as it will be followed, not as it was given", () => {
    expect(safeNextPath("/m\tcp")).toBe("/mcp");
    expect(safeNextPath("/en/../account")).toBe("/account");
  });

  it("falls back for anything that could lead to another site", () => {
    const values = [
      "//evil.test",
      "/\\evil.test",
      "https://evil.test/",
      "javascript:alert(1)",
      "account",
      "",
      // The URL parser drops tabs and newlines, which turns these into //evil.test.
      "/\t/evil.test",
      "/\n/evil.test",
      "/\r/evil.test",
      "/\t\\evil.test",
    ];
    for (const value of values) {
      expect(safeNextPath(value)).toBe("/");
    }
  });

  it("falls back when there is no value", () => {
    expect(safeNextPath(null, "/en")).toBe("/en");
    expect(safeNextPath(undefined)).toBe("/");
  });
});
