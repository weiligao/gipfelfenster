// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import type { Variant } from "@/lib/tours/summary";
import { StagesTable } from "./StagesTable";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const stage = (id: number): Variant => ({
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
  activity: "skitouring",
  remoteEnds: [],
  unknownEnd: null,
  travel: null,
  weather: null,
});

it("shows the first six without numbers, and the others when one asks for them", async () => {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () =>
    root.render(
      <StagesTable
        id="next"
        stages={[1, 2, 3, 4, 5, 6, 7, 8].map(stage)}
        search={{ date: "2026-12-22", from: null }}
        withTravel
        withWeather
        messages={de}
      />,
    ),
  );
  const titles = () =>
    [...container.querySelectorAll("tbody tr td:first-child > div")].map(
      (cell) => cell.querySelector("a")?.textContent,
    );
  expect(titles()).toEqual(["Tour 1", "Tour 2", "Tour 3", "Tour 4", "Tour 5", "Tour 6"]);
  // The star and the tour, no number in front.
  expect(container.querySelector("tbody td > div")?.children).toHaveLength(2);
  expect(container.querySelector("a")?.getAttribute("href")).toBe("/tour/1?date=2026-12-22");
  const all = [...container.querySelectorAll("button")].find(({ textContent }) => textContent === "Alle anzeigen (8)");
  await act(async () => all?.click());
  expect(titles()).toHaveLength(8);
  expect(document.activeElement?.textContent).toBe("Tour 7");
  await act(async () => root.unmount());
  container.remove();
});
