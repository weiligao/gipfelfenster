import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import { UNKNOWN_DAYS } from "@/lib/tour-search";
import { daysChoice, daysLabel, noTravelReason, severalDays } from "./tour-texts";

describe("the days a tour takes", () => {
  it("are named under its title only when they can be several", () => {
    expect(severalDays([1], de)).toBeNull();
    expect(severalDays([], de)).toBeNull();
    expect(severalDays([1, 2], de)).toBe("1–2 Tage");
    expect(severalDays([3], de)).toBe("3 Tage");
  });

  it("are never made up when the source gives none", () => {
    expect(daysLabel([], de)).toBe("Nicht angegeben");
    expect(daysChoice(UNKNOWN_DAYS, de)).toBe("Nicht angegeben");
    expect(daysChoice(1, de)).toBe("1 Tag");
  });
});

describe("noTravelReason", () => {
  it("says how far the nearest stop is, and which end isn't known", () => {
    const remoteEnds = [
      { name: "Konkordiahütte", stopM: 6420, untimed: null },
      { name: "Rifugio", stopM: null, untimed: null },
      { name: "Berghaus", stopM: 2400, untimed: { id: "8510414", name: "Zweisimmen, Sparenmoos" } },
    ];
    expect(noTravelReason({ remoteEnds, unknownEnd: "descent" }, de)).toBe(
      "Konkordiahütte: nächste Haltestelle 6.4 km Luftlinie; Rifugio: keine Haltestelle in der Nähe; Haltestelle Zweisimmen, Sparenmoos: keine Fahrplandaten; Abfahrt nicht eingezeichnet",
    );
  });

  it("says that there is no connection when both ends have a stop", () => {
    expect(noTravelReason({ remoteEnds: [], unknownEnd: null }, de)).toBe(de.tour.noConnection);
  });
});
