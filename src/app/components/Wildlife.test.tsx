import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import { en } from "@/lib/i18n/en";
import { fr } from "@/lib/i18n/fr";
import type { TourWildlife } from "@/lib/notices/wildlife";
import { Wildlife } from "./Wildlife";

const ZONE: TourWildlife["zones"][number] = {
  kind: "rest-zone",
  name: "Avegno (Nr. 18.00)",
  rule: { de: "Andere Bestimmung", fr: "Autre disposition", it: "Altra disposizione" },
  isBinding: false,
  season: "24 dicembre - 31 marzo",
  period: null,
  extra: "Divieto di arrampicata.",
  lang: "it",
  url: null,
  outline: [],
  parts: [{ fromKm: 1.2, toKm: 3.4 }],
  waypoints: [],
};
const html = (value: Partial<TourWildlife>, { messages = de, hasLine = true } = {}) =>
  renderToStaticMarkup(
    <Wildlife
      wildlife={{
        value: { zones: [], outOfSeason: [], mapUrl: "https://map.geo.admin.ch/", ...value },
        source: { name: "BAFU und Kantone", url: "https://example.org" },
        license: { name: "", url: "" },
        asOf: "2026-12-29T04:50:00.000Z",
        method: "stated",
      }}
      hasLine={hasLine}
      messages={messages}
    />,
  );

describe("Wildlife", () => {
  it("marks the source's words with their language, also in English", () => {
    const shown = html({ zones: [ZONE] }, { messages: en });
    expect(shown).toContain('Recommended: <span lang="de">Andere Bestimmung</span>');
    expect(shown).toContain('Protected season: <span lang="it">24 dicembre - 31 marzo</span>');
    expect(shown).toContain('<p lang="it" class="break-words">Divieto di arrampicata.</p>');
    expect(shown).toContain("On the route from kilometer 1.2 to 3.4");
  });

  it("has the source's own rule in French", () => {
    expect(html({ zones: [ZONE] }, { messages: fr })).toContain('<span lang="fr">Autre disposition</span>');
  });

  it("has the zones out of season in one line", () => {
    const outOfSeason = [
      { kind: "rest-zone", name: "Ganter", season: "01.12. - 30.04." },
      { kind: "reserve", name: "Hahnen", season: "01.12. - 30.04." },
    ] as const;
    expect(html({ outOfSeason: [...outOfSeason] })).toContain(
      "ausserhalb der Schutzzeit: Ganter (01.12. - 30.04.), Eidg. Jagdbanngebiet Hahnen (01.12. - 30.04.)",
    );
  });

  it("always links the official map and names the cantons that are missing", () => {
    const shown = html({ zones: [ZONE] });
    expect(shown).toContain('href="https://map.geo.admin.ch/"');
    expect(shown).toContain("Kantone AG, AI, BS, GE, JU, NE, NW, OW, SH, TG, VD, ZH.");
    expect(shown).not.toContain("Geprüft sind nur");
    expect(html({ zones: [ZONE] }, { hasLine: false })).toContain("Geprüft sind nur die Wegpunkte");
  });
});
