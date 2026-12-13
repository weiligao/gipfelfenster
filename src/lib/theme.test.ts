import { describe, expect, it } from "vitest";
import { parseThemeChoice, THEME_INIT_SCRIPT } from "./theme";

describe("parseThemeChoice", () => {
  it.each([
    ["light", "light"],
    ["dark", "dark"],
    [null, "system"],
    ["blue", "system"],
  ])("reads %j as %s", (value, choice) => {
    expect(parseThemeChoice(value)).toBe(choice);
  });
});

describe("THEME_INIT_SCRIPT", () => {
  it("applies a stored choice and ignores anything else", () => {
    const root = { dataset: {} as Record<string, string> };
    const run = (stored: string | null) => {
      root.dataset = {};
      new Function("localStorage", "document", THEME_INIT_SCRIPT)({ getItem: () => stored }, { documentElement: root });
      return root.dataset.theme;
    };
    expect(run("dark")).toBe("dark");
    expect(run("junk")).toBeUndefined();
  });
});
