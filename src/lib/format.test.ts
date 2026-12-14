import { describe, expect, it } from "vitest";
import { formatDay, formatDuration, formatHoursMinutes, formatMetres, formatNumber } from "./format";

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

describe("formatHoursMinutes", () => {
  it.each([
    [45, "0:45 h"],
    [245, "4:05 h"],
    [600, "10:00 h"],
  ])("shows %i minutes as %j", (minutes, text) => {
    expect(formatHoursMinutes(minutes)).toBe(text);
  });
});

describe("formatDay", () => {
  it("shows the weekday and the date, whatever the time zone", () => {
    expect(formatDay("2026-12-19", "de-CH")).toMatch(/^Sa\.?, 19\.12\.?$/);
    expect(formatDay("2026-12-19", "en-GB")).toMatch(/Sat/);
  });
});
