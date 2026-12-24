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
  site: "camptocamp.org",
  alsoAt: [],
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

  it("links the same tour elsewhere, with its grade there when it differs", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const url = "https://schweizmobil.ch/de/wanderland/route-7";
    const grade = {
      value: "T1",
      source: { name: "Wanderland Schweiz (ASTRA)", url },
      license: { name: "Open use", url },
      asOf: "2026-12-14T03:00:00.000Z",
      method: "parsed",
    } as const;
    const alsoAt = [{ title: "ViaGottardo", url, site: "SchweizMobil", grade }];
    await act(async () => {
      root.render(
        <TourTable
          results={results(1, [{ ...tour(1), alsoAt }, tour(2)])}
          search={parseTourSearch({})}
          messages={de}
          origin={{ id: "8503000", name: "Zürich HB" }}
          date="2026-12-22"
          withTravel={false}
          withWeather={false}
        />,
      );
    });
    const items = [...container.querySelectorAll(`li:has(a[href="${url}"])`)].map((item) => item.textContent);
    expect(items.length).toBeGreaterThan(0);
    expect(items[0]).toContain("ViaGottardo");
    expect(items[0]).toContain("auf SchweizMobil · Schwierigkeit T1");
    const headings = [...container.querySelectorAll("h3")].filter((h) => h.textContent === "Dieselbe Tour");
    expect(headings).toHaveLength(items.length);
    await act(async () => {
      root.unmount();
    });
  });

  it("tells screen readers how many tours it added and focuses the first one", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(results(2, [tour(3), tour(4)]))),
    );
    // In the document, so the link can take focus.
    const container = document.body.appendChild(document.createElement("div"));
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
    const status = container.querySelector('[role="status"]');
    expect(status?.textContent).toBe("");

    const showMore = [...container.querySelectorAll("a")].find((a) => a.getAttribute("href")?.includes("page=2"));
    await act(async () => {
      showMore?.click();
    });

    expect(status?.textContent).toBe("2 weitere Touren geladen, 4 von 40 angezeigt.");
    expect(document.activeElement?.getAttribute("href")).toBe("https://www.camptocamp.org/routes/3");
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("announces every load, and says so when a page adds nothing new", async () => {
    // Three pages; the third repeats tours already listed, as after a new data version.
    const pages = [
      [tour(1), tour(2)],
      [tour(3), tour(4)],
      [tour(2), tour(4)],
    ];
    const at = (page: number): TourResults => ({
      total: 6,
      available: 6,
      page,
      pages: 4,
      tours: pages[page - 1] ?? [],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => Response.json(at(Number(new URL(url, "http://x").searchParams.get("page"))))),
    );
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <TourTable
          results={at(1)}
          search={parseTourSearch({})}
          messages={de}
          origin={{ id: "8503000", name: "Zürich HB" }}
          date="2026-12-22"
          withTravel={false}
          withWeather={false}
        />,
      );
    });
    const status = container.querySelector('[role="status"]');
    const showMore = () => [...container.querySelectorAll("a")].find((a) => a.textContent.startsWith("Mehr anzeigen"));

    await act(async () => {
      showMore()?.click();
    });
    expect(status?.textContent).toBe("2 weitere Touren geladen, 4 von 6 angezeigt.");
    // As a click in a browser does, the link takes focus.
    showMore()?.focus();
    await act(async () => {
      showMore()?.click();
    });
    expect(status?.textContent).toBe("Keine weiteren Touren geladen, 4 von 6 angezeigt.");
    // Nothing new to focus: focus stays on the link, which still loads the next page.
    expect(document.activeElement).toBe(showMore());
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("focuses the last tour when the last page adds nothing new and its link goes away", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(results(2, [tour(1), tour(2)]))),
    );
    const container = document.body.appendChild(document.createElement("div"));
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
    const showMore = [...container.querySelectorAll("a")].find((a) => a.textContent.startsWith("Mehr anzeigen"));
    showMore?.focus();
    await act(async () => {
      showMore?.click();
    });

    expect(container.contains(showMore ?? null)).toBe(false);
    expect(document.activeElement?.getAttribute("href")).toBe("https://www.camptocamp.org/routes/2");
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("focuses the last tour again when it was also the one the load before added", async () => {
    // Page 2 adds only tour 3; page 3, the last, repeats it.
    const pages = [[tour(1), tour(2)], [tour(1), tour(3)], [tour(3)]];
    const at = (page: number): TourResults => ({
      total: 5,
      available: 5,
      page,
      pages: 3,
      tours: pages[page - 1] ?? [],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => Response.json(at(Number(new URL(url, "http://x").searchParams.get("page"))))),
    );
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <TourTable
          results={at(1)}
          search={parseTourSearch({})}
          messages={de}
          origin={{ id: "8503000", name: "Zürich HB" }}
          date="2026-12-22"
          withTravel={false}
          withWeather={false}
        />,
      );
    });
    const showMore = () => [...container.querySelectorAll("a")].find((a) => a.textContent.startsWith("Mehr anzeigen"));
    await act(async () => {
      showMore()?.click();
    });
    const tour3 = "https://www.camptocamp.org/routes/3";
    expect(document.activeElement?.getAttribute("href")).toBe(tour3);
    // The next click focuses the link first, as in a browser.
    showMore()?.focus();
    await act(async () => {
      showMore()?.click();
    });

    expect(showMore()).toBeUndefined();
    expect(document.activeElement?.getAttribute("href")).toBe(tour3);
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("says when ascent and descent are calculated", async () => {
    const climb = (method: "stated" | "calculated") => ({
      value: 900,
      source: { name: "swisstopo / SAC", url: "https://www.sac-cas.ch" },
      license: { name: "Open use", url: "https://www.swisstopo.admin.ch" },
      asOf: "2027-01-04T03:47:00.000Z",
      method,
    });
    const container = document.createElement("div");
    await act(async () => {
      createRoot(container).render(
        <TourTable
          results={results(1, [
            { ...tour(1), ascentM: climb("calculated"), descentM: climb("calculated") },
            { ...tour(2), ascentM: climb("stated"), descentM: climb("stated") },
          ])}
          search={parseTourSearch({})}
          messages={de}
          origin={{ id: "8503000", name: "Zürich HB" }}
          date="2026-12-22"
          withTravel={false}
          withWeather={false}
        />,
      );
    });
    expect(container.textContent.split(de.tour.climbCalculated)).toHaveLength(2);
  });
});
