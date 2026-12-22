// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { de } from "@/lib/i18n/de";
import { parseTourSearch } from "@/lib/tour-search";
import type { TourResults, TourSummary } from "@/lib/tours/summary";
import { TourTable } from "./TourTable";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tour = (id: number): TourSummary => ({
  id,
  activity: "skitouring",
  title: `Tour ${id}`,
  url: `https://www.camptocamp.org/routes/${id}`,
  routeType: "round-trip",
  grade: null,
  ascentM: null,
  descentM: null,
  highestPointM: null,
  travel: null,
  weather: null,
  reports: null,
});

const results = (page: number, tours: TourSummary[]): TourResults => ({
  total: 40,
  available: 40,
  page,
  pages: 2,
  tours,
});

/** How often each tour's title links to its page. */
const links = (container: HTMLElement, id: number) =>
  container.querySelectorAll(`a[href="https://www.camptocamp.org/routes/${id}"]`).length;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("TourTable", () => {
  it("doesn't list a tour twice when the next page repeats one", async () => {
    // A new weather version went live between the clicks, and tour 2 moved down to page 2.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(results(2, [tour(2), tour(3)]))),
    );
    const container = document.createElement("div");
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <TourTable
          results={results(1, [tour(1), tour(2)])}
          search={parseTourSearch({})}
          messages={de}
          origin={{ id: "8503000", name: "Zürich HB" }}
          date="2026-12-22"
          withTravel={false}
          withWeather={false}
        />,
      );
    });
    const once = links(container, 1);
    expect(once).toBeGreaterThan(0);

    const showMore = [...container.querySelectorAll("a")].find((a) => a.getAttribute("href")?.includes("page=2"));
    await act(async () => {
      showMore?.click();
    });

    expect(links(container, 3)).toBe(once);
    expect(links(container, 2)).toBe(once);
    await act(async () => {
      root.unmount();
    });
  });
});
