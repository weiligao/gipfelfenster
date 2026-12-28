// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import type { OtherRoute, TourWithRoutes } from "@/lib/tours/summary";
import { VariantsTable } from "./VariantsTable";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const route = (id: number): OtherRoute => ({
  id,
  title: `Route ${id}`,
  site: "SAC",
  ascentM: null,
  descentM: null,
  grade: null,
});

const TOUR = {
  ...route(15),
  title: "Gipfel: Von Süden",
  moreRoutes: [18, 11, 12, 13, 14, 16, 17].map(route),
  group: [11, 12, 13, 14, 15, 16, 17, 18],
} as TourWithRoutes;

it("compares a tour with its variants in the map's order, and adds the others when one asks for them", async () => {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () => {
    root.render(<VariantsTable tour={TOUR} search={{ date: "2026-12-22", from: null }} messages={de} />);
  });
  const rows = () => [...container.querySelectorAll("tbody tr td:first-child")].map((cell) => cell.textContent);
  // Its number, its name, and on phones its facts.
  expect(rows()).toEqual(["5Gipfel: Von SüdenSAC", "6Route 16SAC", "7Route 17SAC", "8Route 18SAC"]);
  expect(container.querySelector("[aria-current]")?.textContent).toBe("Gipfel: Von Süden");
  expect(container.querySelector("a")?.getAttribute("href")).toBe("/tour/16?date=2026-12-22");
  const all = container.querySelector("button");
  expect(all?.textContent).toBe("Alle anzeigen (8)");
  await act(async () => all?.click());
  // The same numbers, with the others where they belong.
  expect(rows()).toHaveLength(8);
  expect(rows().slice(0, 5)).toEqual([
    "1Route 11SAC",
    "2Route 12SAC",
    "3Route 13SAC",
    "4Route 14SAC",
    "5Gipfel: Von SüdenSAC",
  ]);
  expect(document.activeElement?.textContent).toBe("Route 11");
  expect(container.querySelector("button")).toBeNull();
  await act(async () => root.unmount());
  container.remove();
});
