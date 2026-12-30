import { describe, expect, it } from "vitest";
import { surfaceParts } from "./surface";

describe("surfaceParts", () => {
  it("has the share of each surface on the way, always in the same order", () => {
    expect(surfaceParts({ unknown: 1, singleTrail: 0, unpaved: 6, paved: 3 })).toEqual([
      { surface: "paved", km: 3, share: 0.3 },
      { surface: "unpaved", km: 6, share: 0.6 },
      { surface: "unknown", km: 1, share: 0.1 },
    ]);
  });

  it("leaves out a stretch too short to show as a distance", () => {
    expect(surfaceParts({ paved: 0.04, unpaved: 9, singleTrail: 0, unknown: 0 })).toEqual([
      { surface: "unpaved", km: 9, share: 1 },
    ]);
  });
});
