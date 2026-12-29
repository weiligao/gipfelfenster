import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import type { SimilarTour, TourSummary } from "@/lib/tours/summary";
import { TourSources } from "./TourTitle";

const MAP = { site: "map.geo.admin.ch", url: "https://map.geo.admin.ch/#/map?lang=de", title: "Vnà - Ramosch" };
const SAC = { site: "SAC", url: "https://www.sac-cas.ch/de/1", title: "Von Vnà" };

const html = (page: SimilarTour, similar: SimilarTour[] = []) =>
  renderToStaticMarkup(<TourSources tour={{ ...page, similar } as TourSummary} messages={de} />);

describe("TourSources", () => {
  it("says that there is no description when the only page is a map, and links the map", () => {
    expect(html(MAP)).toContain(de.tour.noDescription);
    expect(html(MAP)).toContain(de.tour.mapSource);
    expect(html(MAP)).toContain(`href="${MAP.url}"`);
  });

  it("lists the description of another source and keeps the map apart", () => {
    const text = html(MAP, [SAC]);
    expect(text).not.toContain(de.tour.noDescription);
    expect(text.indexOf(SAC.url)).toBeLessThan(text.indexOf(MAP.url));
  });

  it("has no map line for a tour with a page", () => {
    expect(html(SAC)).not.toContain(de.tour.mapSource);
    expect(html(SAC)).not.toContain(de.tour.noDescription);
  });
});
