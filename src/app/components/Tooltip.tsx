"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A tooltip on a button: opens on hover and keyboard focus, stays open while the pointer is
 * on it, closes on leaving, blur or Escape (WCAG 1.4.13). It is a manual popover, so it sits
 * in the top layer and the table's scroll container doesn't clip it; it opens below the
 * button, aligned to its left (`align="start"`) or right edge. With links in it (`interactive`), Tab moves from the button into
 * the tooltip, which stays open until focus leaves both; it is then not a `tooltip` role,
 * which may hold no focusable content.
 */
export function Tooltip({
  id,
  trigger,
  interactive = false,
  align = "end",
  children,
}: {
  id: string;
  trigger: ReactNode;
  interactive?: boolean;
  align?: "start" | "end";
  children: ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const closing = useRef<number | undefined>(undefined);

  function open() {
    window.clearTimeout(closing.current);
    const anchor = button.current;
    const element = tip.current;
    if (!anchor || !element) {
      return;
    }
    if (!element.matches(":popover-open")) {
      element.showPopover();
    }
    const rect = anchor.getBoundingClientRect();
    // Below the button, or above it when the window has no room below but more above.
    const height = element.offsetHeight;
    const above = rect.bottom + 4 + height > window.innerHeight - 8 && rect.top > window.innerHeight - rect.bottom;
    element.style.top = `${above ? Math.max(8, rect.top - 4 - height) : rect.bottom + 4}px`;
    // Opens towards the side with room: from the button's left edge to the right ("start"),
    // or right-aligned to the left ("end", for columns near the table's right edge).
    const left = align === "start" ? rect.left : rect.right - element.offsetWidth;
    element.style.left = `${Math.max(8, Math.min(left, window.innerWidth - element.offsetWidth - 8))}px`;
  }

  /** Close unless focus moves within the button and the tooltip. */
  function leave(event: FocusEvent) {
    const next = event.relatedTarget;
    if (next instanceof Node && (button.current?.contains(next) || tip.current?.contains(next))) {
      return;
    }
    close();
  }

  function close() {
    window.clearTimeout(closing.current);
    // A short delay, so the pointer can move from the button onto the tooltip.
    closing.current = window.setTimeout(() => tip.current?.hidePopover(), 100);
  }

  // Hovering the button or the tooltip keeps it open. Plain listeners: the pointer is
  // only one way in; the button's focus covers keyboards and touch.
  // Focus inside the tooltip (its links): leaving it closes it, Escape returns to the button.
  useEffect(() => {
    const element = tip.current;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        element?.hidePopover();
        button.current?.focus();
      }
    };
    element?.addEventListener("focusout", leave);
    element?.addEventListener("keydown", escape);
    return () => {
      element?.removeEventListener("focusout", leave);
      element?.removeEventListener("keydown", escape);
    };
  });

  useEffect(() => {
    const elements = [button.current, tip.current];
    for (const element of elements) {
      element?.addEventListener("mouseenter", open);
      element?.addEventListener("mouseleave", close);
    }
    return () => {
      for (const element of elements) {
        element?.removeEventListener("mouseenter", open);
        element?.removeEventListener("mouseleave", close);
      }
    };
  });

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-describedby={id}
        onFocus={open}
        onBlur={(event) => leave(event.nativeEvent)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            tip.current?.hidePopover();
          }
        }}
        className="cursor-help underline decoration-rock-400 decoration-dotted underline-offset-4"
      >
        {trigger}
      </button>
      <div
        ref={tip}
        id={id}
        popover="manual"
        role={interactive ? undefined : "tooltip"}
        className="fixed m-0 max-w-sm rounded-md border border-rock-200 bg-surface px-3 py-2 text-left text-xs font-normal text-rock-800 shadow-lg"
      >
        {children}
      </div>
    </>
  );
}
