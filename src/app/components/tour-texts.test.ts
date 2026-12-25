import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import { endNotes, tourNote } from "./tour-texts";

describe("tourNote", () => {
  it("names the kind and the days only where they aren't a day tour's", () => {
    expect(tourNote({ kind: "day", days: [1] }, de)).toBeNull();
    expect(tourNote({ kind: "stage", days: [1] }, de)).toBe("Etappe");
    expect(tourNote({ kind: "day", days: [1, 2] }, de)).toBe("1–2 Tage");
    expect(tourNote({ kind: "stage", days: [3] }, de)).toBe("Etappe · 3 Tage");
  });
});

describe("endNotes", () => {
  it("says how far the nearest stop is, and which end isn't known", () => {
    const remoteEnds = [
      { name: "Konkordiahütte", stopM: 6420 },
      { name: "Rifugio", stopM: null },
    ];
    expect(endNotes({ remoteEnds, unknownEnd: "descent" }, de)).toEqual([
      "Konkordiahütte: nächste Haltestelle 6.4 km Luftlinie",
      "Rifugio: keine Haltestelle in der Nähe",
      "Abfahrt nicht eingezeichnet",
    ]);
    expect(endNotes({ remoteEnds: [], unknownEnd: null }, de)).toEqual([]);
  });
});
