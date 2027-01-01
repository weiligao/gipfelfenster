import { describe, expect, it } from "vitest";
import type { SameTourLink, Tour } from "./loaded";
import { inLanguage } from "./in-language";
import { otherTitles, shownTitle, titleFor } from "./titles";

const FETCHED = { fetchedAt: "2026-12-14T03:00:00.000Z" };
const alsoAt: SameTourLink = {
  ...FETCHED,
  source: "camptocamp",
  url: "https://www.camptocamp.org/routes/2/fr",
  id: 2,
  title: "Cervin: arête du Hörnli",
  lang: "fr",
  titles: { it: "Cervino: cresta dell'Hörnli" },
};
const tour = (change: Partial<Tour> = {}): Tour => ({
  id: 1,
  activity: "mountaineering",
  title: "Matterhorn: Hörnligrat",
  lang: "de",
  titles: { fr: "Matterhorn: Arête du Hörnli" },
  sources: [{ ...FETCHED, source: "swisstopo", url: "https://www.sac-cas.ch/de/1" }],
  alsoAt: [],
  variants: [],
  approachUrl: null,
  routeType: "round-trip",
  oneWay: false,
  accessPoints: [],
  points: [],
  ascentM: null,
  descentM: null,
  distanceKm: null,
  highestPointM: null,
  climbFrom: null,
  aspects: [],
  skiStyles: [],
  grade: null,
  waypointOrder: null,
  hasLine: false,
  ...change,
});

it("keeps only the titles in other languages", () => {
  expect(otherTitles({ de: "Von Süden", fr: "Du sud", it: null, en: undefined }, "de")).toEqual({ fr: "Du sud" });
  expect(otherTitles({ de: "Von Süden", fr: null }, "de")).toBeNull();
});

describe("inLanguage", () => {
  const shownIn = (locale: "de" | "fr" | "it", change?: Partial<Tour>) => {
    const [found] = inLanguage([tour(change)], locale);
    if (!found) {
      throw new Error("No tour");
    }
    return found;
  };

  it("shows the title in the visitor's language and keeps the source's for what is worked out from it", () => {
    const found = shownIn("fr");
    expect(shownTitle(found)).toEqual({ title: "Matterhorn: Arête du Hörnli", lang: "fr" });
    expect(found.title).toBe("Matterhorn: Hörnligrat");
  });

  it("shows the source's title with its language where there is no other", () => {
    expect(shownTitle(shownIn("de"))).toEqual({ title: "Matterhorn: Hörnligrat", lang: "de" });
    expect(shownTitle(shownIn("it"))).toEqual({ title: "Matterhorn: Hörnligrat", lang: "de" });
  });

  it("keeps the language of a title that reads the same in the visitor's", () => {
    const same = { title: "Piz Palü", titles: { it: "Piz Palü" } };
    expect(shownTitle(shownIn("it", same))).toEqual({ title: "Piz Palü", lang: "de" });
  });

  it("translates the other sources' entries, also under a title that has no translation", () => {
    const [link] = shownIn("it", { alsoAt: [alsoAt] }).alsoAt;
    expect(link && shownTitle(link)).toEqual({ title: "Cervino: cresta dell'Hörnli", lang: "it" });
  });

  it("links Camptocamp's page in the title's language", () => {
    const { titles } = alsoAt;
    const sources: Tour["sources"] = [{ ...FETCHED, source: "camptocamp", url: alsoAt.url }];
    expect(shownIn("it", { sources, titles }).sources[0].url).toBe("https://www.camptocamp.org/routes/2/it");
    expect(shownIn("de", { sources, titles }).sources[0].url).toBe(alsoAt.url);
    expect(shownIn("it", { alsoAt: [alsoAt] }).alsoAt[0]?.url).toBe("https://www.camptocamp.org/routes/2/it");
  });
});

it("names a tour's file in the visitor's language", () => {
  expect(titleFor(tour(), "fr")).toBe("Matterhorn: Arête du Hörnli");
  expect(titleFor(tour(), "en")).toBe("Matterhorn: Hörnligrat");
});
