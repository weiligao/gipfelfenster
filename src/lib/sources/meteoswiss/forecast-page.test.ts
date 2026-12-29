import { describe, expect, it } from "vitest";
import { forecastPageUrl, forecastPlace, pointPlace } from "./forecast-page";

describe("forecastPlace", () => {
  // Each checked against meteoschweiz.admin.ch, December 2026.
  it.each([
    ["Andermatt", "6490", "andermatt/6490"],
    ["Zürich", "8001", "zuerich/8001"],
    ["Göschenen", "6487", "goeschenen/6487"],
    ["Mürren", "3825", "muerren/3825"],
    ["St. Moritz", "7500", "st-moritz/7500"],
    ["St-Luc", "3961", "st-luc/3961"],
    ["Les Diablerets", "1865", "les-diablerets/1865"],
    ["Biel/Bienne", "2502", "biel-bienne/2502"],
    ["La Chaux-de-Fonds", "2300", "la-chaux-de-fonds/2300"],
    ["Valeyres-sous-Rances", "1358", "valeyres-sous-rances/1358"],
    ["Echarlens", "1646", "echarlens/1646"],
    ["Forel (Lavaux)", "1072", "forel-lavaux-/1072"],
    ["Lana (Evolène)", "1983", "lana-evolene-/1983"],
  ])("%s %s", (name, postcode, place) => {
    expect(forecastPlace(name, postcode)).toBe(place);
  });

  it("drops accents other than umlauts", () => {
    expect(forecastPlace("Évolène", "1983")).toBe("evolene/1983");
  });
});

describe("pointPlace", () => {
  // Each checked against meteoschweiz.admin.ch, December 2026.
  it.each([
    ["Six Madun", "six-madun"],
    ["Oberalppass", "oberalppass"],
    ["Säntis", "saentis"],
    ["Domhütte SAC", "domhuette-sac"],
    ["Stockhorn (BE)", "stockhorn-be-"],
    ["Hollandiahütte (Lötschenhütte) SAC", "hollandiahuette-loetschenhuette-sac"],
  ])("%s", (name, place) => {
    expect(pointPlace(name)).toBe(place);
  });
});

describe("forecastPageUrl", () => {
  it("links the page in the page's language", () => {
    expect(forecastPageUrl("andermatt/6490", "de")).toBe(
      "https://www.meteoschweiz.admin.ch/lokalprognose/andermatt/6490.html",
    );
    expect(forecastPageUrl("andermatt/6490", "en")).toBe(
      "https://www.meteoswiss.admin.ch/local-forecasts/andermatt/6490.html",
    );
    expect(forecastPageUrl("andermatt/6490", "fr")).toBe(
      "https://www.meteosuisse.admin.ch/previsions-locales/andermatt/6490.html",
    );
    expect(forecastPageUrl("andermatt/6490", "it")).toBe(
      "https://www.meteosvizzera.admin.ch/previsioni-locali/andermatt/6490.html",
    );
  });
});
