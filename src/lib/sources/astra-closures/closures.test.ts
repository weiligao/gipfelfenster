import { describe, expect, it } from "vitest";
import { parseClosures, parsePeriod, withoutContacts } from "./closures";
import fixtures from "./fixtures/closures-2026-12-28.json";

const closure = (network: "hiking" | "mountain-bike", id: number) =>
  parseClosures(fixtures[network], network).find(({ key }) => key === `${network}:${id}`)?.closure;

describe("parseClosures", () => {
  it("keeps the closed stretches, not the ways around them", () => {
    expect(parseClosures(fixtures.hiking, "hiking").map(({ key }) => key)).toEqual([
      "hiking:2124087",
      "hiking:2123625",
      "hiking:2124073",
      "hiking:2123987",
    ]);
  });

  it("has the source's words, dates and document", () => {
    expect(closure("hiking", 2123987)).toMatchObject({
      hasDetour: true,
      period: { from: "2026-11-03", to: "2027-01-29" },
      texts: {
        de: {
          title: "Brunnen: Gütschweg",
          dates: "03.11.2026 – 29.01.2027",
          url: "https://images.schweizmobil.ch/files/D_20261103_Sperrung_G%C3%BCtschweg-Brunnen%201.pdf",
        },
      },
      mapUrl: expect.stringMatching(/center=26\d{5},12\d{5}&.*layers=ch\.astra\.wanderland-sperrungen_umleitungen$/),
    });
    expect(closure("mountain-bike", 2123623)?.texts.de.title).toBe("Laucherenbahn");
  });

  it("knows a closure without a detour or days", () => {
    expect(closure("hiking", 2123625)).toMatchObject({
      hasDetour: false,
      period: null,
      texts: {
        de: { dates: "bis auf Weiteres", url: null },
        en: { dates: "until further notice" },
        fr: { reason: "Structure démontée ou fermé", dates: "jusqu'à nouvel ordre" },
        it: { reason: "Struttura rimossa o chiusa", dates: "fino a nuovo avviso" },
      },
    });
  });

  it("takes the German words where the others are missing, and only web addresses as links", () => {
    const [first] = fixtures.hiking;
    const properties = { ...first?.properties, title_en: null, title_fr: " ", url1_link_de: "javascript:alert(1)" };
    const [parsed] = parseClosures([{ ...first, properties }], "hiking");
    expect(parsed?.closure.texts).toMatchObject({
      de: { url: null },
      en: { title: "Brücke Mühlau", url: null },
      fr: { title: "Brücke Mühlau" },
    });
  });

  it("fails on a type it doesn't know", () => {
    const [first] = fixtures.hiking;
    const changed = { ...first, properties: { ...first?.properties, sperrungen_type: "new" } };
    expect(() => parseClosures([changed], "hiking")).toThrow();
  });
});

describe("parsePeriod", () => {
  it("reads a plain range only", () => {
    const range = { from: "2026-10-01", to: "2027-03-31" };
    expect(parsePeriod("01.10.2026 – 31.03.2027")).toEqual(range);
    expect(parsePeriod("01.10.2026 bis 31.03.2027")).toEqual(range);
    for (const words of [null, "bis auf Weiteres", "bis Mitte 2027", "04.01.2026 - Bis auf Weiteres"]) {
      expect(parsePeriod(words)).toBeNull();
    }
  });
});

describe("withoutContacts", () => {
  it("drops whom to call and keeps the rest", () => {
    expect(withoutContacts("Gesperrt bis 31.03.2027.\n\nFamilie Muster, Dorf 1\nTelefon: 079 123 45 67")).toBe(
      "Gesperrt bis 31.03.2027.",
    );
    const sentence = "Auskunft zur Sperrung und zur Umleitung gibt die Gemeinde an Werktagen unter";
    expect(withoutContacts(`${sentence} info@example.org.`)).toBe(`${sentence} ….`);
    expect(withoutContacts(null)).toBeNull();
  });
});
