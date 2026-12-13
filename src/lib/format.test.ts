import { describe, expect, it } from "vitest";
import { formatDuration, formatMetres, formatNumber } from "./format";

describe("formatDuration", () => {
  it.each([
    [30, "0.5 h"],
    [60, "1 h"],
    [360, "6 h"],
    [390, "6.5 h"],
  ])("shows %i minutes as %j", (minutes, text) => {
    expect(formatDuration(minutes, "de-CH")).toBe(text);
  });
});

describe("formatMetres", () => {
  it("adds the unit", () => {
    expect(formatMetres(1250, "de-CH")).toMatch(/^1['’]250 m$/);
  });
});

describe("formatNumber", () => {
  it("groups thousands the Swiss way", () => {
    // The separator is an apostrophe; which one depends on the ICU version.
    expect(formatNumber(1250, "de-CH")).toMatch(/^1['’]250$/);
    expect(formatNumber(270, "de-CH")).toBe("270");
    expect(formatNumber(4.5, "de-CH")).toBe("4.5");
  });
});
