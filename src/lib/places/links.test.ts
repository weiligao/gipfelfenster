import { describe, expect, it } from "vitest";
import { entryOf, keptLink, trailKeyOf, websiteUrl, type PlaceLink } from "./links";

const at = (name: string, north = 0) => ({ name, position: { lon: 8, lat: 46 + north / 111_195 } });

describe("entryOf", () => {
  it.each([
    ["Konkordiahütte SAC", "Konkordiahütte"],
    ["Länta-Hütte SAC", "Läntahütte"],
    ["Rifugio Garzonera", "Capanna Garzonera"],
    ["Chamanna da Grialetsch CAS", "Grialetschhütte"],
    ["Chamonna dal Linard CAS", "Chamanna dal Linard"],
    ["Berggasthaus Älggialp", "Berggasthaus Aelggialp"],
    ["Hotel Griesalp", "Griesalp Hotels - Hotel Berghaus"],
  ])("finds %s as %s", (ours, theirs) => {
    const entry = at(theirs, 150);
    expect(entryOf(at(ours), [entry])).toBe(entry);
  });

  it("takes the nearest of its name", () => {
    const entries = [at("Restaurant Griesalp", 120), at("Hotel Griesalp", 40), at("Hotel Griesalp", -90)];
    expect(entryOf(at("Hotel Griesalp"), entries)).toBe(entries[1]);
  });

  it("finds none farther than 200 m, or under another name right beside it", () => {
    expect(entryOf(at("Hotel Griesalp"), [at("Hotel Griesalp", 230)])).toBeNull();
    expect(entryOf(at("Gemmi Lodge"), [at("Berghotel Wildstrubel", 5)])).toBeNull();
    // Nothing but words for any hut.
    expect(entryOf(at("Berghaus"), [at("Restaurant", 5)])).toBeNull();
  });
});

describe("websiteUrl", () => {
  it("reads an address as people write it", () => {
    expect(websiteUrl("https://www.bertol.ch/de?a=1")).toBe("https://www.bertol.ch/de?a=1");
    expect(websiteUrl(" www.bertol.ch ")).toBe("https://www.bertol.ch/");
    expect(websiteUrl("http://a.ch;http://b.ch")).toBe("http://a.ch/");
    expect(websiteUrl("bertol.ch:8080/x")).toBe("https://bertol.ch:8080/x");
  });

  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)//a.ch",
    "data:text/html,x",
    "mailto:a@b.ch",
    "https://a@b.ch",
    "nein",
    "",
    null,
    undefined,
  ])("refuses %s", (text) => {
    expect(websiteUrl(text)).toBeNull();
  });
});

describe("keptLink", () => {
  const link: PlaceLink = { url: "https://a.ch/", source: "openstreetmap" };

  it("keeps a link that works or can't be judged, and forgets that it was gone", () => {
    expect(keptLink(link, "works", { ...link, gone: true })).toEqual(link);
    expect(keptLink(link, "unclear", undefined)).toEqual(link);
  });

  it("gives a page that was fine until now one more week", () => {
    const gone = { ...link, gone: true };
    expect(keptLink(link, "gone", link)).toEqual(gone);
    expect(keptLink({ ...link, url: "http://a.ch/" }, "gone", link)).toEqual(gone);
    expect(keptLink(link, "gone", { ...link, gone: true })).toBeNull();
    expect(keptLink(link, "gone", undefined)).toBeNull();
    expect(keptLink(link, "gone", { ...link, url: "https://b.ch/" })).toBeNull();
  });

  it("drops one that leads to another site", () => {
    expect(keptLink(link, "moved", link)).toBeNull();
    expect(keptLink(link, "moved", undefined, { showMoved: true })).toEqual(link);
  });
});

describe("trailKeyOf", () => {
  it("has the number of a cross-country trail's page, and nothing for another tour's", () => {
    expect(trailKeyOf("https://schweizmobil.ch/de/langlaufen/route-471")).toBe("trail-471");
    expect(trailKeyOf("https://schweizmobil.ch/de/winterwandern/route-471")).toBeNull();
  });
});
