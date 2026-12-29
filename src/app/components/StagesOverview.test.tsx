// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import type { OtherRoute, TourStages } from "@/lib/tours/summary";
import { hasStages, StagesOverview } from "./StagesOverview";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const route = (id: number): OtherRoute => ({
  id,
  title: `Tour ${id}`,
  lang: "de",
  site: "SAC",
  source: "swisstopo",
  readAt: "2026-12-14T03:00:00.000Z",
  ascentM: null,
  descentM: null,
  climbNote: null,
  grade: null,
});

let root: Root | undefined;

const render = async (stages: TourStages) => {
  const container = document.createElement("div");
  const created = createRoot(container);
  root = created;
  await act(async () =>
    created.render(
      <StagesOverview
        chosen={[{ id: 2, night: false }]}
        stages={stages}
        search={{ date: "2026-12-22", from: null }}
        messages={de}
      />,
    ),
  );
  return container;
};

// Otherwise React may still work when the test's window is gone.
afterEach(async () => {
  await act(async () => root?.unmount());
});

const texts = (container: Element, selector: string) =>
  [...container.querySelectorAll(selector)].map((element) => element.textContent);

it("shows the first tour of each place, and the others when one opens them", async () => {
  const container = await render({
    connections: [
      { relation: "before", place: "Hütte SAC", routes: [route(5), route(6), route(7)] },
      { relation: "after", place: "Gipfel", routes: [route(8)] },
    ],
    series: [],
  });
  expect(texts(container, "dt")).toEqual(["Bis Hütte SAC", "Ab Gipfel"]);
  expect(texts(container, "summary")).toEqual(["Weitere (2)"]);
  expect(texts(container, "details a")).toEqual(["Tour 6", "Davor einfügen", "Tour 7", "Davor einfügen"]);
  // Added on the same day, also at a hut: the visitor chooses a night on the next page.
  expect([...container.querySelectorAll("dd > a:nth-of-type(2)")].map((link) => link.getAttribute("href"))).toEqual([
    "/tour/combined?stages=5-2&date=2026-12-22",
    "/tour/combined?stages=2-8&date=2026-12-22",
  ]);
  expect(container.querySelector("a")?.getAttribute("href")).toBe("/tour/5?date=2026-12-22");
});

it("shows the stages next to one with their variants, and the whole route with the current one marked", async () => {
  const container = await render({
    connections: [],
    series: [
      {
        name: "Via Alpina",
        previous: { route: route(1), variants: [route(9)] },
        next: null,
        stages: [
          { id: 1, number: 1, title: "Vaduz – Sargans" },
          { id: 2, number: 2, title: "Sargans – Weisstannen" },
        ],
      },
    ],
  });
  expect(texts(container, "h3")).toEqual(["Via Alpina"]);
  expect(texts(container, "dt")).toEqual(["Vorherige Etappe"]);
  expect(texts(container, "summary")).toEqual(["Varianten dazu (1)", "Alle 2 Etappen"]);
  expect(texts(container, "[aria-current]")).toEqual(["Sargans – Weisstannen"]);
});

it("knows when there is nothing to show", () => {
  expect(hasStages({ connections: [], series: [] })).toBe(false);
});
