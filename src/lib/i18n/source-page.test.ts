import { describe, expect, it } from "vitest";
import { sourcePage } from "./source-page";

const SAC = "https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/";

describe("sourcePage", () => {
  it("keeps the German address in German", () => {
    expect(sourcePage(`${SAC}9172/skitouren/4775`, "de")).toBe(`${SAC}9172/skitouren/4775`);
  });

  // The addresses answer (December 2026); with another word for the activity, the French and English ones don't.
  it.each([
    ["fr", "skitouren", "fr/cabanes-et-courses/portail-des-courses-du-cas/9172/randonnee-a-ski/4775"],
    ["fr", "schneeschuhtouren", "fr/cabanes-et-courses/portail-des-courses-du-cas/9172/randonnee-en-raquettes/4775"],
    ["it", "skitouren", "it/capanne-e-escursioni/portale-escursionistico-del-cas/9172/scialpinismo/4775"],
    [
      "it",
      "schneeschuhtouren",
      "it/capanne-e-escursioni/portale-escursionistico-del-cas/9172/escursioni-con-le-racchette/4775",
    ],
    ["en", "skitouren", "en/huts-and-tours/sac-route-portal/9172/ski-touring/4775"],
    ["en", "schneeschuhtouren", "en/huts-and-tours/sac-route-portal/9172/snowshoeing/4775"],
  ] as const)("leads to the SAC's page in %s for %s", (locale, activity, path) => {
    expect(sourcePage(`${SAC}9172/${activity}/4775`, locale)).toBe(`https://www.sac-cas.ch/${path}`);
  });

  it("leads to a hut's page at the SAC, and leaves a page of an activity it doesn't know", () => {
    expect(sourcePage(`${SAC}2147000247`, "en")).toBe(
      "https://www.sac-cas.ch/en/huts-and-tours/sac-route-portal/2147000247",
    );
    expect(sourcePage(`${SAC}9172/klettern/1`, "fr")).toBe(`${SAC}9172/klettern/1`);
  });

  it("changes only the language of SchweizMobil's routes and swisstopo's map", () => {
    expect(sourcePage("https://schweizmobil.ch/de/wanderland/route-1/etappe-3", "it")).toBe(
      "https://schweizmobil.ch/it/wanderland/route-1/etappe-3",
    );
    expect(sourcePage("https://map.geo.admin.ch/#/map?lang=de&z=6", "fr")).toBe(
      "https://map.geo.admin.ch/#/map?lang=fr&z=6",
    );
  });

  it.each([
    "https://schweizmobil.ch/de/sperrungen-umleitungen",
    "https://www.camptocamp.org/routes/1",
    "https://www.sac-cas.ch/de/huetten-und-touren/",
  ])("leaves %s", (url) => {
    expect(sourcePage(url, "fr")).toBe(url);
  });
});
