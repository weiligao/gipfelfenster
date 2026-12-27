import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import { noTravelReason, tourNote } from "./tour-texts";

describe("tourNote", () => {
  it("names a stage and several days, and nothing for other tours", () => {
    expect(tourNote({ kind: "day", days: [1] }, de)).toBeNull();
    expect(tourNote({ kind: "other", days: [1] }, de)).toBeNull();
    expect(tourNote({ kind: "stage", days: [1] }, de)).toBe("Etappe");
    expect(tourNote({ kind: "day", days: [1, 2] }, de)).toBe("1–2 Tage");
    expect(tourNote({ kind: "stage", days: [3] }, de)).toBe("Etappe · 3 Tage");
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
