import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import { sourceValues } from "./TourDetails";

const NONE = { ascentMin: null, descentMin: null, walkingMin: null, walkingBackMin: null, distanceKm: null };
const shown = (stated: Partial<typeof NONE> | Record<string, number>, site = "SchweizMobil") =>
  sourceValues({ ...NONE, ...stated }, site, de).map(({ label, value }) => `${label}: ${value}`);

describe("sourceValues", () => {
  it("names the source of each time and of the length", () => {
    expect(shown({ ascentMin: 210, descentMin: 150 }, "SAC")).toEqual([
      "Aufstiegszeit laut SAC: 3:30 h",
      "Abstiegszeit laut SAC: 2:30 h",
    ]);
    expect(shown({ walkingMin: 135, walkingBackMin: 85, distanceKm: 3.1 })).toEqual([
      "Distanz laut SchweizMobil: 3.1 km",
      "Gehzeit laut SchweizMobil: 2:15 h, Gegenrichtung 1:25 h",
    ]);
  });

  it("gives a walking time that is the same in both directions once", () => {
    expect(shown({ walkingMin: 75, walkingBackMin: 75 })).toEqual(["Gehzeit laut SchweizMobil: 1:15 h je Richtung"]);
  });

  it("leaves out what the source doesn't state", () => {
    expect(shown({})).toEqual([]);
    expect(shown({ walkingMin: 45 })).toEqual(["Gehzeit laut SchweizMobil: 0:45 h"]);
  });
});
