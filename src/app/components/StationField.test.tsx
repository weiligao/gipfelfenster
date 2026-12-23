// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { de } from "@/lib/i18n/de";
import type { TravelStop } from "@/lib/travel/stop";
import { StationField } from "./StationField";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ZURICH: TravelStop = { id: "8503000", name: "Zürich HB" };
const BERN: TravelStop = { id: "8507000", name: "Bern" };
const text = {
  label: de.filters.stationLabel,
  clear: de.filters.stationClear,
  none: de.filters.stationNone,
  failed: de.filters.stationFailed,
};

let container: HTMLDivElement;
let root: Root;
let onPick: ReturnType<typeof vi.fn<(stop: TravelStop) => void>>;

beforeEach(async () => {
  vi.useFakeTimers();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  onPick = vi.fn<(stop: TravelStop) => void>();
  await act(async () => {
    root.render(<StationField station={ZURICH} text={text} onPick={onPick} />);
  });
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const field = () => container.querySelector('[role="combobox"]') as HTMLInputElement;
const status = () => container.querySelector('[role="status"]') as HTMLElement;
const options = () => [...container.querySelectorAll('[role="listbox"] [role="option"]')];

/** Types `value` into the field and waits for its suggestions. */
async function type(value: string) {
  const input = field();
  await act(async () => {
    input.focus();
    // React tracks the value it set; the native setter makes the change visible to it.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
}

describe("StationField", () => {
  it("lists the suggestions as options, with nothing in the status line", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json([BERN])),
    );
    await type("Ber");
    expect(options().map((option) => option.textContent)).toEqual(["Bern"]);
    expect(field().getAttribute("aria-expanded")).toBe("true");
    expect(status().textContent).toBe("");
  });

  it("says when no stop matches, in a status line outside the listbox", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json([])),
    );
    await type("Xyz");
    expect(status().textContent).toBe(de.filters.stationNone);
    expect(container.querySelector('[role="listbox"]')?.textContent).toBe("");
    expect(field().getAttribute("aria-expanded")).toBe("false");
  });

  it("says when the suggestions couldn't be loaded, and asks again on the next key", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    await type("Ber");
    expect(status().textContent).toBe(de.filters.stationFailed);

    fetch.mockImplementation(async () => Response.json([BERN]));
    await type("Bern");
    expect(status().textContent).toBe("");
    expect(onPick).toHaveBeenCalledWith(BERN);
  });

  it("says the same when the request doesn't reach the server", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await type("Ber");
    expect(status().textContent).toBe(de.filters.stationFailed);
  });
});
