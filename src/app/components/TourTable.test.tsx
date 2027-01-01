// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { de } from "@/lib/i18n/de";
import { parseTourSearch } from "@/lib/tour-search";
import type { TourResults, TourSummary } from "@/lib/tours/summary";
import { moreRoutesHeading } from "./tour-texts";
import { TourTable } from "./TourTable";
import { rememberRows } from "./list-place";
import { reloadAccount } from "./useAccount";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tour = (id: number): TourSummary => ({
  id,
  leftOutBy: [],
  activity: "skitouring",
  title: `Tour ${id}`,
  lang: "de",
  url: `https://www.camptocamp.org/routes/${id}`,
  site: "camptocamp.org",
  source: "camptocamp",
  readAt: "2026-12-14T03:00:00.000Z",
  similar: [],
  approachUrl: null,
  hasLine: true,
  remoteEnds: [],
  unknownEnd: null,
  grade: null,
  ascentM: null,
  descentM: null,
  distanceKm: null,
  skiStyles: null,
  climbNote: null,
  target: null,
  highestPointM: null,
  travel: null,
  weather: null,
  reports: null,
  closures: null,
  firing: null,
  moreReports: false,
});

const results = (page: number, tours: TourSummary[]): TourResults => ({
  total: 40,
  available: 40,
  page,
  pages: 2,
  hidden: [],
  tours,
});

/** How often a tour is listed. */
const links = (container: HTMLElement, id: number) => container.querySelectorAll(`a[href="/tour/${id}"]`).length;

afterEach(() => {
  // The rows a test added are kept in memory.
  rememberRows("", 1, []);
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
          withTravel={false}
          withWeather={false}
          withHide={false}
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

  it("links each tour to its page only", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const other = "https://www.camptocamp.org/routes/9";
    const linked: TourSummary = {
      ...tour(1),
      similar: [{ site: "Camptocamp", url: other, title: "Le Sommet", lang: "fr" }],
    };
    await act(async () => {
      root.render(
        <TourTable
          results={results(1, [linked, tour(2)])}
          search={parseTourSearch({})}
          messages={de}
          withTravel={false}
          withWeather={false}
          withHide={false}
        />,
      );
    });
    expect(container.querySelector(`a[href="${other}"]`)).toBeNull();
    const row = container.querySelector('tr[id="tour-1"]');
    expect([...(row?.querySelectorAll("a") ?? [])].map((link) => link.textContent)).toEqual(["Tour 1"]);
    await act(async () => {
      root.unmount();
    });
  });

  it("names the target with its elevation, and opens a row's values on phones", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const sourced = {
      source: { name: "Camptocamp", url: "" },
      license: { name: "", url: "" },
      asOf: "",
      method: "calculated" as const,
    };
    const led: TourSummary = { ...tour(1), target: { ...sourced, value: { name: "Kronberg", elevationM: 1662 } } };
    const loop: TourSummary = { ...tour(2), highestPointM: { ...sourced, value: 2030 } };
    await act(async () => {
      root.render(
        <TourTable
          results={results(1, [led, loop])}
          search={parseTourSearch({})}
          messages={de}
          withTravel={false}
          withWeather={false}
          withHide={false}
        />,
      );
    });
    expect(container.querySelector("#tour-1")?.textContent).toMatch(/Kronberg, 1.662\u00a0m/);
    expect(container.querySelector("#tour-2")?.textContent).toMatch(
      /Kein einzelnes Ziel bekannt\. Höchster Punkt: 2.030 m/,
    );

    const details = container.querySelector<HTMLElement>("#tour-1-details");
    const button = container.querySelector<HTMLElement>('[aria-controls="tour-1-details"]');
    expect(details?.hidden).toBe(true);
    await act(async () => button?.click());
    expect(button?.getAttribute("aria-expanded")).toBe("true");
    expect(details?.hidden).toBe(false);
    expect(details?.textContent).toContain("Kronberg");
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
          withTravel={false}
          withWeather={false}
          withHide={false}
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
      total: 6,
      available: 6,
      page,
      pages: 4,
      hidden: [],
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
          withTravel={false}
          withWeather={false}
          withHide={false}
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

  it("keeps the rows it added for when one comes back from a tour's page", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(results(2, [tour(3), tour(4)]))),
    );
    // A search of its own, as the rows are kept by search.
    const search = parseTourSearch({ grade: "WS" });
    const container = document.createElement("div");
    const show = async (first: TourSummary[]) => {
      const root = createRoot(container);
      await act(async () => {
        root.render(
          <TourTable
            results={results(1, first)}
            search={search}
            messages={de}
            withTravel={false}
            withWeather={false}
            withHide={false}
          />,
        );
      });
      return root;
    };
    const titles = () => [...container.querySelectorAll('tr[id^="tour-"] a[href^="/tour/"]')].map((a) => a.textContent);
    const root = await show([tour(1), tour(2)]);
    await act(async () => {
      [...container.querySelectorAll("a")].find((a) => a.textContent.startsWith("Mehr anzeigen"))?.click();
    });
    await act(async () => root.unmount());
    // Tour 3 moved up to the first page meanwhile: it is listed once.
    const back = await show([tour(1), tour(3)]);
    expect(titles()).toEqual(["Tour 1", "Tour 3", "Tour 4"]);
    await act(async () => back.unmount());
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
          withTravel={false}
          withWeather={false}
          withHide={false}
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
      total: 5,
      available: 5,
      page,
      pages: 3,
      hidden: [],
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
          withTravel={false}
          withWeather={false}
          withHide={false}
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

  it("moves the focus to the next tour when one is hidden, and then skips none", async () => {
    // Without tour 1, tour 3 moves up to the first page.
    const pages: Record<string, TourSummary[]> = { "1": [tour(2), tour(3)], "2": [tour(4)] };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.startsWith("/api/tours")) {
          const page = new URL(url, "http://x").searchParams.get("page") ?? "1";
          return Response.json(results(Number(page), pages[page] ?? []));
        }
        const answers: Record<string, unknown> = {
          "/api/account": { signedIn: true, passkeys: [] },
          "/api/favorites": { favorites: [], hidden: [] },
        };
        return Response.json(answers[url] ?? {});
      }),
    );
    // The tests before were signed out.
    await reloadAccount();
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <TourTable
          results={results(1, [tour(1), tour(2)])}
          search={parseTourSearch({})}
          messages={de}
          withTravel={false}
          withWeather={false}
          withHide
        />,
      );
    });
    const hide = container.querySelector<HTMLElement>('[aria-label="Ausblenden: Tour 1"]');
    hide?.focus();
    await act(async () => hide?.click());
    await act(async () => vi.waitFor(() => expect(links(container, 1)).toBe(0)));
    expect(document.activeElement?.textContent).toBe("Tour 2");

    await act(async () => {
      [...container.querySelectorAll("a")].find((a) => a.textContent.startsWith("Mehr anzeigen"))?.click();
    });
    const titles = [...container.querySelectorAll('tr[id^="tour-"] a[href^="/tour/"]')].map((a) => a.textContent);
    expect(titles).toEqual(["Tour 2", "Tour 3", "Tour 4"]);
    await act(async () => root.unmount());
    container.remove();
  });

  it("heads a climb's other routes at the same place as routes, not variants", () => {
    expect(moreRoutesHeading({ ...tour(1), activity: "rock_climbing" }, de)).toBe("Weitere Routen");
    expect(moreRoutesHeading({ ...tour(1), activity: "mountaineering" }, de)).toBe("Weitere Varianten");
  });
});
