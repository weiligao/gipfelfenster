// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { de } from "@/lib/i18n/de";
import { parseTourSearch } from "@/lib/tour-search";
import type { TourMarker, TourWithRoutes } from "@/lib/tours/summary";
import { PlaceCard, TourCard } from "./TourCard";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const marker = (id: number): TourMarker => ({
  id,
  title: `Tour ${id}`,
  position: { lon: 8, lat: 46.5 },
  weather: "good",
  conditions: null,
  fits: true,
});

it("lists the tours at one place to choose from", async () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  const onChoose = vi.fn();
  await act(async () => {
    root.render(<PlaceCard markers={[marker(1), marker(2)]} onChoose={onChoose} onClose={vi.fn()} messages={de} />);
  });
  expect(container.textContent).toContain("2 Touren an diesem Ort");
  const second = [...container.querySelectorAll("li button")].at(1) as HTMLButtonElement;
  expect(second.textContent).not.toContain(de.results.leftOut);
  await act(async () => second.click());
  expect(onChoose).toHaveBeenCalledExactlyOnceWith(2);
  await act(async () => root.unmount());
});

it("marks a tour at the place that the filters leave out", async () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  const markers = [marker(1), { ...marker(2), fits: false }];
  await act(async () => {
    root.render(<PlaceCard markers={markers} onChoose={vi.fn()} onClose={vi.fn()} messages={de} />);
  });
  const texts = [...container.querySelectorAll("li")].map((item) => item.textContent);
  expect(texts).toEqual([
    expect.not.stringContaining("Ausserhalb"),
    expect.stringContaining("Ausserhalb deiner Filter"),
  ]);
  await act(async () => root.unmount());
});

it("says so when a tour's values can't be loaded", async () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <TourCard
        title="Tour 7"
        tour={null}
        failed
        search={parseTourSearch({ activity: "hike", view: "map" })}
        routeNote={null}
        withTravel
        withWeather
        marks={new Map()}
        onVariant={vi.fn()}
        onClose={vi.fn()}
        messages={de}
      />,
    );
  });
  expect(container.textContent).toContain("Tour 7");
  expect(container.querySelector('[role="alert"]')?.textContent).toBe(de.map.tourError);
  await act(async () => root.unmount());
});

it("says which filters leave the tour out, and closes only an open note on Escape, itself on the next", async () => {
  const container = document.body.appendChild(document.createElement("div"));
  // jsdom has no popovers.
  HTMLElement.prototype.showPopover = vi.fn();
  HTMLElement.prototype.hidePopover = vi.fn();
  const root = createRoot(container);
  const onClose = vi.fn();
  const tour = {
    ...marker(7),
    leftOutBy: ["weather", "connection"],
    site: "SAC",
    activity: "hiking",
    target: null,
    grade: null,
    ascentM: null,
    descentM: null,
    travel: null,
    remoteEnds: [],
    unknownEnd: null,
    weather: { value: { weather: { rating: "poor", reasons: [] }, conditions: null } },
    moreRoutes: [],
    group: [7],
  } as unknown as TourWithRoutes;
  await act(async () => {
    root.render(
      <TourCard
        title="Tour 7"
        tour={tour}
        failed={false}
        search={parseTourSearch({ activity: "hike", view: "map" })}
        routeNote={null}
        withTravel
        withWeather
        marks={new Map()}
        onVariant={vi.fn()}
        onClose={onClose}
        messages={de}
      />,
    );
  });
  expect(container.textContent).toContain("Ausserhalb deiner Filter: Wetter, Keine Verbindung");
  expect([...container.querySelectorAll("dt")].map((label) => label.textContent)).toEqual([
    "Ziel",
    "Schwierigkeit",
    "Distanz",
    "Aufstieg",
    "Abstieg",
    "Reisezeit",
    "Wetter",
    "Verhältnisse",
  ]);
  const note = container.querySelector<HTMLButtonElement>('[aria-controls="card-conditions"]');
  const escape = () =>
    act(async () => void note?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  await act(async () => note?.click());
  expect(note?.getAttribute("aria-expanded")).toBe("true");
  await escape();
  expect(note?.getAttribute("aria-expanded")).toBe("false");
  expect(onClose).not.toHaveBeenCalled();
  await escape();
  expect(onClose).toHaveBeenCalledOnce();
  await act(async () => root.unmount());
  container.remove();
});
