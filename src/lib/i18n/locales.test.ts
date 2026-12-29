import { describe, expect, it } from "vitest";
import type { Locale } from ".";
import { findLocale, localePath, preferredLocale, withoutLocale } from "./locales";

const BOTH: Locale[] = ["de", "en"];

describe("localePath", () => {
  it("leaves German addresses as they are", () => {
    expect(localePath("de", "/")).toBe("/");
    expect(localePath("de", "/tour/1?date=2026-12-30")).toBe("/tour/1?date=2026-12-30");
  });

  it("puts another language first, without a slash after it on the home page", () => {
    expect(localePath("en", "/")).toBe("/en");
    expect(localePath("en", "/?activity=hike")).toBe("/en?activity=hike");
    expect(localePath("en", "/?activity=hike#tour-1")).toBe("/en?activity=hike#tour-1");
    expect(localePath("en", "/tour/1?date=2026-12-30")).toBe("/en/tour/1?date=2026-12-30");
  });
});

describe("withoutLocale", () => {
  it("is the German address, from what the visitor sees and what the server sees", () => {
    expect(withoutLocale("/en/tour/1", BOTH)).toBe("/tour/1");
    expect(withoutLocale("/en", BOTH)).toBe("/");
    expect(withoutLocale("/de", BOTH)).toBe("/");
    expect(withoutLocale("/de/tour/1", BOTH)).toBe("/tour/1");
    expect(withoutLocale("/", BOTH)).toBe("/");
    expect(withoutLocale("/tour/1", BOTH)).toBe("/tour/1");
  });

  it("only takes a whole part for a language", () => {
    expect(withoutLocale("/ending", BOTH)).toBe("/ending");
  });
});

describe("preferredLocale", () => {
  it("is the browser's first language that has pages, whatever its region", () => {
    expect(preferredLocale(["rm-CH", "EN-gb", "de"], BOTH)).toBe("en");
    expect(preferredLocale(["ja"], BOTH)).toBeUndefined();
  });
});

describe("findLocale", () => {
  it("knows only the languages with pages", () => {
    expect(findLocale("de")).toBe("de");
    expect(findLocale("en")).toBeUndefined();
    expect(findLocale(undefined)).toBeUndefined();
  });
});
