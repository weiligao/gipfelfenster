import { describe, expect, it } from "vitest";
import { fill, getMessages, type Locale, type Messages } from ".";
import { LANGUAGE_NAMES } from "./locale";

const LOCALES = Object.keys(LANGUAGE_NAMES) as Locale[];
const TRANSLATED = LOCALES.filter((locale) => locale !== "de");

/** Every leaf path of a dictionary, e.g. "home.heading". */
function leafPaths(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) {
    return [prefix];
  }
  return Object.entries(value).flatMap(([key, child]) => leafPaths(child, prefix ? `${prefix}.${key}` : key));
}

function allStrings(messages: Messages): string[] {
  return leafPaths(messages).map((path) =>
    path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], messages),
  ) as string[];
}

describe("i18n", () => {
  it.each(TRANSLATED)("has the same keys in %s as in German", (locale) => {
    expect(leafPaths(getMessages(locale))).toEqual(leafPaths(getMessages("de")));
  });

  it.each(LOCALES)("has no empty strings in %s", (locale) => {
    expect(allStrings(getMessages(locale)).filter((text) => text.trim() === "")).toEqual([]);
  });

  it("puts no-break spaces before French punctuation and inside its quotation marks", () => {
    expect(allStrings(getMessages("fr")).filter((text) => / [:;?!»]|« /.test(text))).toEqual([]);
  });

  it("writes Swiss Standard German without ß", () => {
    expect(allStrings(getMessages("de")).some((text) => text.includes("ß"))).toBe(false);
  });
});

describe("fill", () => {
  it("fills placeholders and leaves unknown ones", () => {
    expect(fill("{count} Touren, Seite {page}", { count: 3 })).toBe("3 Touren, Seite {page}");
  });
});

describe("placeholders", () => {
  it.each(TRANSLATED)("are the same in %s as in German", (locale) => {
    const placeholders = (messages: Messages) =>
      allStrings(messages).map((text) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort());
    expect(placeholders(getMessages(locale))).toEqual(placeholders(getMessages("de")));
  });
});
