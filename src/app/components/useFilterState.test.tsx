// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseTourSearch, type TourSearch } from "@/lib/tour-search";
import { useFilterState } from "./useFilterState";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const apply = vi.hoisted(() => vi.fn());
vi.mock("./SearchShell", () => ({ useApplySearch: () => apply }));

const TODAY = "2026-12-14";
let root: Root;
let filters: ReturnType<typeof useFilterState>;

function Probe({ search }: { search: TourSearch }) {
  const current = useFilterState(search, TODAY);
  useEffect(() => {
    filters = current;
  });
  return null;
}

/** Renders the filters for the results of `query`, as the server does. */
const show = (query: Record<string, string>) =>
  act(async () => {
    root.render(<Probe search={parseTourSearch(query)} />);
  });
/** Makes a change and lets the filters' pause pass, twice over. */
async function change(make: () => void) {
  await act(async () => {
    make();
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(600);
  });
}
const STEP = { step: true };

beforeEach(() => {
  // In summer: hikes are the default.
  vi.useFakeTimers({ now: new Date("2026-07-01T12:00:00Z") });
  apply.mockReset();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  root = createRoot(document.createElement("div"));
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  vi.useRealTimers();
});

describe("useFilterState", () => {
  it("makes each change a step, but a slider's further moves replace its step", async () => {
    await show({});
    await change(() => filters.slide("travelHours", 6));
    expect(apply).toHaveBeenLastCalledWith("?activity=hike&travel-max=6", STEP);
    window.history.pushState(null, "", "/?travel-max=6");
    await show({ "travel-max": "6" });
    await change(() => filters.slide("travelHours", 5));
    expect(apply).toHaveBeenLastCalledWith("?activity=hike&travel-max=5", { step: false });
    window.history.replaceState(null, "", "/?travel-max=5");
    await show({ "travel-max": "5" });
    await change(() => filters.update({ withReports: true }));
    expect(apply).toHaveBeenLastCalledWith(expect.stringContaining("reports=recent"), STEP);
  });

  it("searches once the visitor pauses typing, as one step, and keeps what was typed", async () => {
    await show({});
    await change(() => filters.slide("text", "piz "));
    expect(apply).toHaveBeenLastCalledWith("?activity=hike&q=piz", STEP);
    window.history.pushState(null, "", "/?activity=hike&q=piz");
    await show({ activity: "hike", q: "piz" });
    expect(filters.state.text).toBe("piz ");
    await change(() => filters.slide("text", "piz pal"));
    expect(apply).toHaveBeenLastCalledWith("?activity=hike&q=piz+pal", { step: false });
  });

  it("stays on the map when a filter changes", async () => {
    window.history.replaceState(null, "", "/?activity=hike&view=map");
    await show({ activity: "hike", view: "map" });
    await change(() => filters.update({ withReports: true }));
    expect(apply).toHaveBeenLastCalledWith("?activity=hike&reports=recent&view=map", STEP);
  });

  it("adds no step after Back, however long the results take", async () => {
    window.history.replaceState(null, "", "/?reports=recent&sort=name");
    await show({ reports: "recent", sort: "name" });
    // The step before had another order: only the filters count.
    await change(() => {
      window.history.replaceState(null, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(filters.state.withReports).toBe(false);
    expect(apply).not.toHaveBeenCalled();
  });

  it("restores the remembered filters once and without a step, however long the results take", async () => {
    localStorage.setItem("filters", "reports=recent");
    await show({});
    await change(() => {});
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith("?activity=hike&reports=recent");
  });
});
