// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Tooltip } from "./Tooltip";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no popover API: a set of the open popovers stands in for the top layer.
const opened = new WeakSet<Element>();
const matches = Element.prototype.matches;
beforeEach(() => {
  HTMLElement.prototype.showPopover = function showPopover(this: HTMLElement) {
    opened.add(this);
  };
  HTMLElement.prototype.hidePopover = function hidePopover(this: HTMLElement) {
    opened.delete(this);
  };
  vi.spyOn(Element.prototype, "matches").mockImplementation(function popoverMatches(this: Element, selector: string) {
    return selector === ":popover-open" ? opened.has(this) : matches.call(this, selector);
  });
});

let container: HTMLDivElement;
let root: Root;

async function render(interactive: boolean) {
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => {
    root.render(
      <>
        <Tooltip id="tip" trigger="?" interactive={interactive} label="Reisezeit" closeLabel="Schliessen">
          Text <a href="https://www.sbb.ch">SBB</a>
        </Tooltip>
        <button type="button">elsewhere</button>
      </>,
    );
  });
}

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const trigger = () => container.querySelector("button") as HTMLButtonElement;
const tip = () => container.querySelector("#tip") as HTMLElement;
const isOpen = () => opened.has(tip());
const key = (target: Element, name: string) =>
  act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  });

describe("Tooltip, plain", () => {
  it("describes its button, opens on focus and closes shortly after blur", async () => {
    vi.useFakeTimers();
    await render(false);
    expect(tip().getAttribute("role")).toBe("tooltip");
    expect(trigger().getAttribute("aria-describedby")).toBe("tip");
    await act(async () => {
      trigger().focus();
    });
    expect(isOpen()).toBe(true);
    await act(async () => {
      (container.querySelector("button:last-of-type") as HTMLButtonElement).focus();
    });
    expect(isOpen()).toBe(true);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(isOpen()).toBe(false);
  });

  it("opens on hover and closes on Escape, though focus isn't on its button", async () => {
    await render(false);
    await act(async () => {
      trigger().dispatchEvent(new MouseEvent("mouseenter"));
    });
    expect(isOpen()).toBe(true);
    await key(document.body, "Escape");
    expect(isOpen()).toBe(false);
  });

  it("closes on Escape on its focused button", async () => {
    await render(false);
    await act(async () => {
      trigger().focus();
    });
    await key(trigger(), "Escape");
    expect(isOpen()).toBe(false);
  });
});

describe("Tooltip, interactive (toggletip)", () => {
  it("doesn't open on focus; a click opens it as a dialog and a second click closes it", async () => {
    await render(true);
    await act(async () => {
      trigger().focus();
    });
    expect(isOpen()).toBe(false);
    await act(async () => {
      trigger().click();
    });
    expect(isOpen()).toBe(true);
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
    expect(tip().getAttribute("role")).toBe("dialog");
    expect(tip().getAttribute("aria-label")).toBe("Reisezeit");
    await act(async () => {
      trigger().click();
    });
    expect(isOpen()).toBe(false);
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
  });

  it("Escape on a link inside closes it and gives focus back to the button", async () => {
    await render(true);
    await act(async () => {
      trigger().click();
    });
    const link = tip().querySelector("a") as HTMLAnchorElement;
    await act(async () => {
      link.focus();
    });
    expect(isOpen()).toBe(true);
    await key(link, "Escape");
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(trigger());
  });

  it("closes on its close button and on a click outside", async () => {
    await render(true);
    await act(async () => {
      trigger().click();
    });
    await act(async () => {
      (tip().querySelector('button[aria-label="Schliessen"]') as HTMLButtonElement).click();
    });
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(trigger());

    await act(async () => {
      trigger().click();
    });
    await act(async () => {
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    expect(isOpen()).toBe(false);
  });
});
