import { expect, it } from "vitest";
import { worse } from "./worse";

it("is the worse of the two ratings, the only one known, or none", () => {
  expect(worse({ weather: "good", conditions: "poor" })).toBe("poor");
  expect(worse({ weather: "fair", conditions: "good" })).toBe("fair");
  expect(worse({ weather: "good", conditions: null })).toBe("good");
  expect(worse({ weather: null, conditions: "fair" })).toBe("fair");
  expect(worse({ weather: null, conditions: null })).toBeNull();
});
