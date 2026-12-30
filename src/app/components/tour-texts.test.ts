import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import { noConditionsReason, noTravelReason } from "./tour-texts";

describe("noTravelReason", () => {
  it("names the ends without a stop or a timetable, and says which end isn't known", () => {
    const remoteEnds = [
      { name: "Konkordiahütte", untimed: null, website: null },
      { name: "Berghaus", untimed: { id: "8510414", name: "Zweisimmen, Sparenmoos" }, website: null },
    ];
    expect(noTravelReason({ remoteEnds, unknownEnd: "descent" }, de)).toBe(
      "Konkordiahütte: keine Haltestelle in der Nähe; Haltestelle Zweisimmen, Sparenmoos: keine Fahrplandaten, Betrieb selbst prüfen; Abfahrt nicht eingezeichnet",
    );
  });

  it("says that there is no connection when both ends have a stop", () => {
    expect(noTravelReason({ remoteEnds: [], unknownEnd: null }, de)).toBe(de.tour.noConnection);
  });
});

describe("noConditionsReason", () => {
  it("says what is missing, or that the tour type is never rated", () => {
    expect(noConditionsReason("skitouring", de)).toBe(de.tour.noSnowDepth);
    expect(noConditionsReason("winter_hiking", de)).toBe(de.tour.noBulletin);
    expect(noConditionsReason("cross_country_skiing", de)).toBe(de.tour.notRated);
  });
});
