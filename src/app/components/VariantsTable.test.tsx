// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import type { TourWithRoutes, Variant } from "@/lib/tours/summary";
import { VariantsTable } from "./VariantsTable";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const route = (id: number): Variant => ({
  id,
  title: `Route ${id}`,
  lang: "de",
  site: "SAC",
  source: "swisstopo",
  readAt: "2026-12-14T03:00:00.000Z",
  ascentM: null,
  descentM: null,
  climbNote: null,
  grade: null,
  activity: "skitouring",
  remoteEnds: [],
  unknownEnd: null,
  travel: null,
  weather: null,
});

const TOUR = {
  ...route(15),
  title: "Gipfel: Von Süden",
  moreRoutes: [18, 11, 12, 13, 14, 16, 17].map(route),
  group: [11, 12, 13, 14, 15, 16, 17, 18],
} as TourWithRoutes;

it("compares the other variants in the map's order with their numbers there, and adds the rest when one asks for them", async () => {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <VariantsTable tour={TOUR} search={{ date: "2026-12-22", from: null }} withTravel withWeather messages={de} />,
    );
  });
  // Its number and its name; on phones its values follow.
  const rows = () =>
    [...container.querySelectorAll("tbody tr td:first-child > div")].map((cell) =>
      [cell.firstElementChild, cell.querySelector("a")].map((part) => part?.textContent).join(""),
    );
  expect(rows()).toEqual(["6Route 16", "7Route 17", "8Route 18"]);
  expect(container.textContent).not.toContain("Gipfel: Von Süden");
  expect(container.querySelector("a")?.getAttribute("href")).toBe("/tour/16?date=2026-12-22");
  const showAll = () =>
    [...container.querySelectorAll("button")].find((button) => button.textContent.startsWith("Alle anzeigen"));
  const all = showAll();
  expect(all?.textContent).toBe("Alle anzeigen (7)");
  await act(async () => all?.click());
  // The same numbers, with the others where they belong.
  expect(rows()).toHaveLength(7);
  expect(rows().slice(0, 5)).toEqual(["1Route 11", "2Route 12", "3Route 13", "4Route 14", "6Route 16"]);
  expect(document.activeElement?.textContent).toBe("Route 11");
  expect(showAll()).toBeUndefined();
  await act(async () => root.unmount());
  container.remove();
});

it("shows a variant's travel time and ratings, or why it has none", () => {
  const good = { rating: "good" as const, reasons: [] };
  const poor = { rating: "poor" as const, reasons: [] };
  const weather = { value: { weather: good, conditions: poor } } as unknown as Variant["weather"];
  const tour = {
    ...TOUR,
    moreRoutes: [
      { ...route(16), travel: { minutes: 125 }, weather },
      { ...route(17), remoteEnds: [{ name: "Murgsee", untimed: null, website: null }] },
    ],
    group: [15, 16, 17],
  } as TourWithRoutes;
  const table = (withTravel: boolean) =>
    new DOMParser().parseFromString(
      renderToStaticMarkup(
        <VariantsTable
          tour={tour}
          search={{ date: null, from: null }}
          withTravel={withTravel}
          withWeather
          messages={de}
        />,
      ),
      "text/html",
    );
  const container = table(true);
  const headings = (of: Document) => [...of.querySelectorAll("th")].map((heading) => heading.textContent);
  expect(headings(container)).toEqual([
    "Tour",
    "Schwierigkeit",
    "Aufstieg",
    "Abstieg",
    "Reisezeit",
    "Wetter",
    "Verhältnisse",
  ]);
  const [timed, remote] = container.querySelectorAll("tbody tr");
  expect(timed?.children[4]?.textContent).toBe("2:05 h");
  const icons = (row?: Element) =>
    [...(row?.children ?? [])].slice(4).map((cell) => cell.querySelector("button svg")?.getAttribute("aria-label"));
  expect(icons(timed)).toEqual([undefined, "Gut", "Schlecht"]);
  expect(icons(remote)).toEqual(["Keine Angabe", "Keine Angabe", "Keine Angabe"]);
  expect(remote?.children[4]?.textContent).toContain("Murgsee: keine Haltestelle in der Nähe");
  expect(headings(table(false))).not.toContain("Reisezeit");
});
