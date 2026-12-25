// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { de } from "@/lib/i18n/de";
import { parseTourSearch } from "@/lib/tour-search";
import type { TourMarker } from "@/lib/tours/summary";
import { PlaceCard, TourCard } from "./TourCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const marker = (id: number): TourMarker => ({
  id,
  title: `Tour ${id}`,
  position: { lon: 8, lat: 46.5 },
  weather: "good",
  conditions: null,
});

afterEach(() => {
  vi.unstubAllGlobals();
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
  await act(async () => second.click());
  expect(onChoose).toHaveBeenCalledExactlyOnceWith(2);
  await act(async () => root.unmount());
});

it("says so when a tour's values can't be loaded", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status: 500 })),
  );
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <TourCard
        marker={marker(7)}
        search={parseTourSearch({ activity: "hike", view: "map" })}
        routeNote={null}
        withTravel
        withWeather
        onChoose={vi.fn()}
        onClose={vi.fn()}
        messages={de}
      />,
    );
  });
  expect(fetch).toHaveBeenCalledWith("/api/tours/7?activity=hike", expect.anything());
  expect(container.textContent).toContain("Tour 7");
  expect(container.querySelector('[role="alert"]')?.textContent).toBe(de.map.tourError);
  await act(async () => root.unmount());
});
