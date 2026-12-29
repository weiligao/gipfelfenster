// @vitest-environment jsdom
import type { Map as MapLibre } from "maplibre-gl";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TourActivity } from "@/lib/tours/tour";
import { useLinesInView, type MapView } from "./useLinesInView";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The library needs WebGL and a worker, which jsdom doesn't have.
vi.mock("./useMapLibre", () => ({
  LINE_TARGETS: "line-targets",
  LINES_MIN_ZOOM: 12,
  NOTHING: { type: "FeatureCollection", features: [] },
  ROUTE: "route",
  VARIANT_TARGETS: "variant-targets",
}));

/** Around Andermatt, in one tile; and with its neighbor to the east. */
const VIEW: MapView = { zoom: 12, box: [8.55, 46.6, 8.65, 46.7] };
const WIDER: MapView = { zoom: 12, box: [8.55, 46.6, 8.85, 46.7] };
const WEST = "/api/tours/lines/hike/536/361";
const EAST = "/api/tours/lines/hike/537/361";
const line = (id: number) => ({
  id,
  line: [
    [8.5, 46.6],
    [8.9, 46.7],
  ],
});

type Data = { features: { properties: { id: number } }[] };
type Click = (event: unknown) => void;
const setData = vi.fn<(data: Data) => void>();
const queryRenderedFeatures = vi.fn<(at: unknown, options: { layers: string[] }) => unknown[]>();
const onChoose = vi.fn<(ids: number[]) => void>();
const fetchMock = vi.fn<(url: string) => Promise<Response>>();
let click: Click | undefined;
const map = {
  getSource: () => ({ setData }),
  on: (_type: string, _layer: string, listener: Click) => {
    click = listener;
  },
  off: vi.fn(),
  queryRenderedFeatures,
} as unknown as MapLibre;

let root: Root;

interface Shown {
  view: MapView | null;
  activity?: TourActivity;
  shownIds?: ReadonlySet<number>;
  drawnIds?: readonly number[];
}

const ALL = new Set([1, 2, 3]);

function Probe({ view, activity = "hiking", shownIds = ALL, drawnIds = [] }: Shown) {
  useLinesInView(map, view, { activity, shownIds, drawnIds, onChoose });
  return null;
}

const show = (shown: Shown) =>
  act(async () => {
    root.render(<Probe {...shown} />);
  });
const drawn = () => setData.mock.lastCall?.[0].features.map(({ properties }) => properties.id);
const asked = () => fetchMock.mock.calls.map(([url]) => url);
const features = (...ids: number[]) => ids.map((id) => ({ properties: { id } }));

beforeEach(() => {
  const tiles: Record<string, unknown[]> = { [WEST]: [line(1), line(2)], [EAST]: [line(2), line(3)] };
  fetchMock.mockReset().mockImplementation(async (url) => Response.json({ lines: tiles[url] ?? [] }));
  vi.stubGlobal("fetch", fetchMock);
  setData.mockReset();
  onChoose.mockReset();
  queryRenderedFeatures.mockReset().mockReturnValue([]);
  root = createRoot(document.createElement("div"));
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  vi.unstubAllGlobals();
});

describe("useLinesInView", () => {
  it("loads nothing until zoomed in", async () => {
    await show({ view: null });
    await show({ view: { ...VIEW, zoom: 11 } });
    expect(asked()).toEqual([]);
    expect(drawn()).toEqual([]);
  });

  it("loads the tiles in view, each once, and draws a line in two of them once", async () => {
    await show({ view: VIEW });
    expect(drawn()).toEqual([1, 2]);
    await show({ view: WIDER });
    expect(drawn()).toEqual([1, 2, 3]);
    await show({ view: VIEW });
    expect(drawn()).toEqual([1, 2]);
    expect(asked()).toEqual([WEST, EAST]);
  });

  it("draws only the tours the filters leave, and not those with a line of their own", async () => {
    await show({ view: WIDER, shownIds: new Set([2, 3]) });
    expect(drawn()).toEqual([2, 3]);
    await show({ view: WIDER, shownIds: new Set([2, 3]), drawnIds: [3] });
    expect(drawn()).toEqual([2]);
  });

  it("asks for the lines of another activity", async () => {
    await show({ view: VIEW });
    await show({ view: VIEW, activity: "skitouring" });
    expect(asked()).toEqual([WEST, "/api/tours/lines/ski-tour/536/361"]);
    expect(drawn()).toEqual([]);
  });

  it("asks again for a tile that failed, after the next move", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    await show({ view: VIEW });
    expect(drawn()).toEqual([]);
    await show({ view: { ...VIEW } });
    expect(asked()).toEqual([WEST, WEST]);
    expect(drawn()).toEqual([1, 2]);
  });

  it("chooses the line under the pointer before others within a finger's width", async () => {
    await show({ view: VIEW });
    queryRenderedFeatures.mockImplementation((_at, { layers }) => (layers.includes("lines") ? features(2, 2) : []));
    click?.({ point: { x: 10, y: 10 }, features: features(1, 2) });
    expect(onChoose).toHaveBeenLastCalledWith([2]);
    queryRenderedFeatures.mockReturnValue([]);
    click?.({ point: { x: 10, y: 10 }, features: features(1, 2) });
    expect(onChoose).toHaveBeenLastCalledWith([1, 2]);
  });

  it("leaves a click on the chosen tour's line or a variant's to them", async () => {
    await show({ view: VIEW });
    queryRenderedFeatures.mockImplementation((_at, { layers }) => (layers.includes("route") ? features(9) : []));
    click?.({ point: { x: 10, y: 10 }, features: features(1) });
    expect(onChoose).not.toHaveBeenCalled();
  });
});
