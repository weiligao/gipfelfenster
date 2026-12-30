import { describe, expect, it } from "vitest";
import type { Locale } from ".";
import { apiLocale, apiPath, findLocale, localeOfPath, localePath, withoutLocale } from "./locale";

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

describe("apiPath", () => {
  it("names the language of a text the API answers with, except German", () => {
    expect(apiPath("de", "/api/tours?page=2")).toBe("/api/tours?page=2");
    expect(apiPath("fr", "/api/tours?page=2")).toBe("/api/tours?page=2&lang=fr");
    expect(apiPath("fr", "/api/tours/1/gpx")).toBe("/api/tours/1/gpx?lang=fr");
  });

  it("is read back, German for anything else", () => {
    expect(apiLocale(new URLSearchParams("page=2&lang=fr"))).toBe("fr");
    expect(apiLocale(new URLSearchParams("lang=nope"))).toBe("de");
    expect(apiLocale(new URLSearchParams())).toBe("de");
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

describe("findLocale", () => {
  it("knows only the languages with pages", () => {
    expect(findLocale("de")).toBe("de");
    expect(findLocale("en")).toBe("en");
    expect(findLocale("en", ["de"])).toBeUndefined();
    expect(findLocale("nope")).toBeUndefined();
    expect(findLocale(undefined)).toBeUndefined();
  });
});

describe("localeOfPath", () => {
  it("reads the language of an address, German when it names none", () => {
    expect(["/", "/account", "/fr", "/en?q=x", "/it/tour/1"].map(localeOfPath)).toEqual(["de", "de", "fr", "en", "it"]);
  });
});
