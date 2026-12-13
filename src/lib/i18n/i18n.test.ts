import { describe, expect, it } from "vitest";
import { fill, getMessages, type Messages } from ".";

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
  it("has the same keys in every language", () => {
    expect(leafPaths(getMessages("en"))).toEqual(leafPaths(getMessages("de")));
  });

  it("has no empty strings", () => {
    for (const locale of ["de", "en"] as const) {
      expect(allStrings(getMessages(locale)).every((text) => text.trim().length > 0)).toBe(true);
    }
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
  it("are the same in every language", () => {
    const placeholders = (messages: Messages) =>
      allStrings(messages).map((text) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort());
    expect(placeholders(getMessages("en"))).toEqual(placeholders(getMessages("de")));
  });
});
