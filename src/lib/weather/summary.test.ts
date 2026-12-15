import { describe, expect, it } from "vitest";
import { sky } from "./summary";

describe("sky", () => {
  it.each([
    [0, "clear"],
    [2, "partly"],
    [3, "overcast"],
    [45, "fog"],
    [61, "rain"],
    [73, "snow"],
    [86, "snow"],
    [96, "thunderstorm"],
  ] as const)("shows code %i as %s", (code, expected) => {
    expect(sky(code)).toBe(expected);
  });
});
