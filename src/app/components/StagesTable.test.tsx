// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import type { Variant } from "@/lib/tours/summary";
import { FIRST_PARTS, StagePartsContext } from "./map/stage-parts";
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

const TOUR = { id: 100, group: [100] };
const LINKS = "tbody tr td:first-child a";

it("shows those on the map with their numbers, the others when one chooses their part or asks for all", async () => {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  function Page() {
    const [shown, setShown] = useState(FIRST_PARTS);
    return (
      <StagePartsContext value={{ shown, choose: (kind, part) => setShown({ ...shown, [kind]: part }) }}>
        <StagesTable
          kind="next"
          tour={TOUR}
          stages={{ previous: [], next: [1, 2, 3, 4, 5, 6, 7, 8].map(stage) }}
          search={{ date: "2026-12-22", from: null }}
          withTravel
          withWeather
          messages={de}
        />
      </StagePartsContext>
    );
  }
  await act(async () => root.render(<Page />));
  const titles = () => [...container.querySelectorAll(LINKS)].map((link) => link.textContent);
  const numbers = () => [...container.querySelectorAll<HTMLElement>("tbody .border-dashed")];
  const click = (text: string) =>
    act(async () => [...container.querySelectorAll("button")].find((button) => button.textContent === text)?.click());
  expect(titles()).toEqual(["Tour 1", "Tour 2", "Tour 3", "Tour 4"]);
  expect(numbers().map(({ textContent }) => textContent)).toEqual(["1", "2", "3", "4"]);
  expect(container.querySelector("a")?.getAttribute("href")).toBe("/tour/1?date=2026-12-22");
  expect(container.querySelector("[role=group]")?.getAttribute("aria-label")).toBe("Nächste Etappen: Auf der Karte");

  await click("5–8");
  expect(titles()).toEqual(["Tour 5", "Tour 6", "Tour 7", "Tour 8"]);
  expect(container.querySelector("[aria-pressed=true][class*=tabular]")?.textContent).toBe("5–8");

  await click("1–4");
  await click("Alle anzeigen (8)");
  expect(titles()).toHaveLength(8);
  expect(document.activeElement?.textContent).toBe("Tour 5");
  // Those that aren't on the map are gray, and the focus stays where it is when the part changes.
  const gray = () =>
    numbers().flatMap(({ style, textContent }) => (style.color === "rgb(85, 85, 85)" ? textContent : []));
  expect(gray()).toEqual(["5", "6", "7", "8"]);
  await click("5–8");
  expect(gray()).toEqual(["1", "2", "3", "4"]);
  expect(document.activeElement?.textContent).toBe("Tour 5");
  await act(async () => root.unmount());
  container.remove();
});

it("offers no choice when all are on the map", () => {
  const html = renderToStaticMarkup(
    <StagesTable
      kind="previous"
      tour={TOUR}
      stages={{ previous: [1, 2, 3, 4, 5, 6, 7].map(stage), next: [] }}
      search={{ date: null, from: null }}
      withTravel
      withWeather
      messages={de}
    />,
  );
  expect(html).toContain("Tour 7");
  expect(html).not.toContain("Auf der Karte");
});
