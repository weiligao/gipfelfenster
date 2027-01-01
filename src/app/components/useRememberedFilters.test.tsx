// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRememberedFilters } from "./useRememberedFilters";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe({ query, restore }: { query: string; restore: (query: string) => string }) {
  useRememberedFilters(query, restore);
  return null;
}

let root: Root;
/** Applies the stored query as it is, like the filters do when every parameter still exists. */
const restore = vi.fn((query: string) => query);

const render = (query: string) =>
  act(async () => {
    root.render(<Probe query={query} restore={restore} />);
  });

beforeEach(() => {
  // In winter: ski tours are the default.
  vi.useFakeTimers({ now: new Date("2026-12-14T12:00:00Z"), toFake: ["Date"] });
  localStorage.clear();
  restore.mockClear();
  root = createRoot(document.createElement("div"));
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

describe("useRememberedFilters", () => {
  it("stores every change, without the day, the text, the page, the view and the tour", async () => {
    await render("");
    await render("?activity=hike&q=horn&date=2026-12-24&page=2&view=map&tour=7");
    expect(localStorage.getItem("filters")).toBe("activity=hike");
    await render("?activity=hike&travel-max=3");
    expect(localStorage.getItem("filters")).toBe("activity=hike&travel-max=3");
  });

  it("restores the filters on a visit without any, and keeps the day of the URL", async () => {
    localStorage.setItem("filters", "activity=hike");
    window.history.replaceState(null, "", "/?date=2026-12-24");
    await render("?date=2026-12-24");
    expect(restore).toHaveBeenCalledExactlyOnceWith("?activity=hike&date=2026-12-24");
  });

  it("doesn't overwrite the stored filters with the defaults rendered while restoring", async () => {
    localStorage.setItem("filters", "activity=hike");
    await render("");
    expect(localStorage.getItem("filters")).toBe("activity=hike");
    // The restored filters arrive; from here on changes are stored again.
    await render("?activity=hike");
    await render("?activity=skitouring");
    expect(localStorage.getItem("filters")).toBe("activity=skitouring");
  });

  it("doesn't remember the season's default activity, unless with a grade or the barrier-free filter", async () => {
    await render("?activity=hike");
    await render("?activity=ski-tour");
    expect(localStorage.getItem("filters")).toBe("");
    await render("?activity=ski-tour&travel-max=3");
    expect(localStorage.getItem("filters")).toBe("travel-max=3");
    await render("?activity=ski-tour&grade-max=3");
    expect(localStorage.getItem("filters")).toBe("activity=ski-tour&grade-max=3");
    vi.setSystemTime(new Date("2027-07-01T12:00:00Z"));
    await render("?activity=ski-tour");
    expect(localStorage.getItem("filters")).toBe("activity=ski-tour");
    // Only hikes have it: with another season's activity it would be lost.
    await render("?activity=hike&barrier-free=only");
    expect(localStorage.getItem("filters")).toBe("activity=hike&barrier-free=only");
  });

  it("leaves a link that sets filters as it was sent", async () => {
    localStorage.setItem("filters", "activity=hike");
    window.history.replaceState(null, "", "/?activity=skitouring");
    await render("?activity=skitouring");
    expect(restore).not.toHaveBeenCalled();
  });

  it("remembers what a link sets only once the visitor changes a filter", async () => {
    localStorage.setItem("filters", "activity=hike&travel-max=3");
    window.history.replaceState(null, "", "/?activity=hike&weather=any");
    await render("?activity=hike&weather=any");
    await render("?activity=hike&weather=any&date=2026-12-24");
    expect(localStorage.getItem("filters")).toBe("activity=hike&travel-max=3");
    await render("?activity=hike&weather=any&travel-max=2");
    expect(localStorage.getItem("filters")).toBe("activity=hike&weather=any&travel-max=2");
  });

  it("works without remembering when the browser blocks storage", async () => {
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    await render("");
    await render("?activity=hike");
    expect(restore).not.toHaveBeenCalled();
    expect(Storage.prototype.setItem).toHaveBeenCalled();
  });
});
