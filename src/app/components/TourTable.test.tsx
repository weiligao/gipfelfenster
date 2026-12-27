// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { de } from "@/lib/i18n/de";
import { parseTourSearch } from "@/lib/tour-search";
import type { TourResults, TourSummary } from "@/lib/tours/summary";
import { moreRoutesHeading } from "./TourLinks";
import { TourTable } from "./TourTable";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tour = (id: number): TourSummary => ({
  id,
  activity: "skitouring",
  title: `Tour ${id}`,
  url: `https://www.camptocamp.org/routes/${id}`,
  site: "camptocamp.org",
  similar: [],
  moreRoutes: [],
  moreRoutesTotal: 0,
  routeType: "round-trip",
  kind: "day",
  days: [1],
  remoteEnds: [],
  unknownEnd: null,
  grade: null,
  ascentM: null,
  descentM: null,
  highestPointM: null,
  travel: null,
  weather: null,
  reports: null,
});

const results = (page: number, tours: TourSummary[]): TourResults => ({
  dayChoices: [1],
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

  it("links the tour's page at each source and lists the other routes to the same target", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const other = "https://www.camptocamp.org/routes/9";
    const sourced = <T,>(value: T) => ({
      value,
      source: { name: "Camptocamp", url: other },
      license: { name: "CC BY-SA 3.0", url: other },
      asOf: "2026-12-14T03:00:00.000Z",
      method: "stated" as const,
    });
    const linked: TourSummary = {
      ...tour(1),
      similar: [{ site: "Camptocamp", url: other, title: "Le Sommet" }],
      moreRoutes: [
        { id: 7, title: "Von Süden", site: "SAC", ascentM: sourced(900), descentM: null, grade: sourced("WS") },
      ],
      moreRoutesTotal: 1,
    };
    await act(async () => {
      root.render(
        <TourTable
          results={results(1, [linked, tour(2)])}
          search={parseTourSearch({})}
          messages={de}
          origin={{ id: "8503000", name: "Zürich HB" }}
          date="2026-12-22"
          withTravel={false}
          withWeather={false}
        />,
      );
    });
    const page = container.querySelector(`a[href="${other}"]`);
    expect(page?.textContent).toMatch(/^Camptocamp/);
    expect(page?.getAttribute("aria-label")).toMatch(/^Camptocamp: Le Sommet /);
    // The title isn't a link: it opens the details.
    const title = [...container.querySelectorAll("button")].find((b) => b.textContent === tour(1).title);
    expect(title?.getAttribute("aria-expanded")).toBe("false");
    await act(async () => title?.click());
    expect(title?.getAttribute("aria-expanded")).toBe("true");
    // Each tour's own details link to it on the map.
    expect(container.querySelector('a[href="/?activity=ski-tour&view=map&tour=1"]')?.textContent).toBe(
      "Auf Karte anzeigen",
    );
    // A variant opens below its title, with the values the API has for it and a link to the map.
    const variant = [...container.querySelectorAll("button")].find((b) => b.textContent.startsWith("Von Süden"));
    expect(variant?.textContent).toMatch(/^Von Süden · SAC · Aufstieg 900\sm · WS$/);
    const fetchTour = vi.fn(() => Promise.resolve(Response.json({ ...tour(7), title: "Gipfel: Von Süden" })));
    vi.stubGlobal("fetch", fetchTour);
    await act(async () => {
      variant?.click();
    });
    expect(fetchTour).toHaveBeenCalledWith("/api/tours/7?activity=ski-tour", expect.anything());
    expect(variant?.getAttribute("aria-expanded")).toBe("true");
    const opened = variant?.nextElementSibling as HTMLElement | null | undefined;
    expect(opened?.hidden).toBe(false);
    expect(opened?.querySelector('a[aria-label*="Gipfel: Von Süden"]')).not.toBeNull();
    expect(opened?.querySelector('a[href="/?activity=ski-tour&view=map&tour=7"]')?.textContent).toBe(
      "Auf Karte anzeigen",
    );
    // Tour 2 has none.
    const count = (heading: string) =>
      [...container.querySelectorAll("h3")].filter((h) => h.textContent === heading).length;
    expect(count("Weitere Varianten")).toBe(1);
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
    expect(document.activeElement?.textContent).toBe(tour(3).title);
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
      dayChoices: [1],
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

  it("loads the variants after the first ones when one asks for them, and focuses the first it added", async () => {
    const route = (id: number) => ({
      id,
      title: `Route ${id}`,
      site: "SAC",
      ascentM: null,
      descentM: null,
      grade: null,
    });
    const first = { ...tour(1), moreRoutes: [route(11), route(12)], moreRoutesTotal: 4 };
    const fetchAll = vi.fn(() =>
      Promise.resolve(Response.json({ ...first, moreRoutes: [route(11), route(12), route(13), route(14)] })),
    );
    vi.stubGlobal("fetch", fetchAll);
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <TourTable
          results={results(1, [first])}
          search={parseTourSearch({})}
          messages={de}
          origin={{ id: "8503000", name: "Zürich HB" }}
          date="2026-12-22"
          withTravel={false}
          withWeather={false}
        />,
      );
    });
    const buttons = (start: string) =>
      [...container.querySelectorAll("button")].filter((button) => button.textContent.startsWith(start));
    expect(buttons("Route")).toHaveLength(2);
    // Only what is visible takes focus: open the details first.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-label^="Details zu"]')?.click();
    });
    const [showAll] = buttons("Alle anzeigen");
    expect(showAll?.textContent).toBe("Alle anzeigen (4)");
    await act(async () => {
      showAll?.click();
    });
    expect(fetchAll).toHaveBeenCalledExactlyOnceWith("/api/tours/1?activity=ski-tour", expect.anything());
    expect(buttons("Route").map((button) => button.textContent)).toEqual([
      "Route 11 · SAC",
      "Route 12 · SAC",
      "Route 13 · SAC",
      "Route 14 · SAC",
    ]);
    expect(buttons("Alle anzeigen")).toEqual([]);
    expect(document.activeElement).toBe(buttons("Route 13")[0]);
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
    expect(document.activeElement?.textContent).toBe(tour(2).title);
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("focuses the last tour again when it was also the one the load before added", async () => {
    // Page 2 adds only tour 3; page 3, the last, repeats it.
    const pages = [[tour(1), tour(2)], [tour(1), tour(3)], [tour(3)]];
    const at = (page: number): TourResults => ({
      dayChoices: [1],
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
    const tour3 = tour(3).title;
    expect(document.activeElement?.textContent).toBe(tour3);
    // The next click focuses the link first, as in a browser.
    showMore()?.focus();
    await act(async () => {
      showMore()?.click();
    });

    expect(showMore()).toBeUndefined();
    expect(document.activeElement?.textContent).toBe(tour3);
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("heads a climb's other routes at the same place as routes, not variants", () => {
    expect(moreRoutesHeading({ ...tour(1), activity: "rock_climbing" }, de)).toBe("Weitere Routen");
    expect(moreRoutesHeading({ ...tour(1), activity: "mountaineering" }, de)).toBe("Weitere Varianten");
  });
});
