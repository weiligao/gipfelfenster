"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A tooltip on a button: opens on hover and keyboard focus, stays open while the pointer is
 * on it, closes on leaving, blur or Escape (WCAG 1.4.13). It is a manual popover, so it sits
 * in the top layer and the table's scroll container doesn't clip it; it opens below the
 * button, right-aligned.
 */
export function Tooltip({ id, trigger, children }: { id: string; trigger: ReactNode; children: ReactNode }) {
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
    element.style.top = `${rect.bottom + 4}px`;
    element.style.left = `${Math.max(8, rect.right - element.offsetWidth)}px`;
  }

  function close() {
    window.clearTimeout(closing.current);
    // A short delay, so the pointer can move from the button onto the tooltip.
    closing.current = window.setTimeout(() => tip.current?.hidePopover(), 100);
  }

  // Hovering the button or the tooltip keeps it open. Plain listeners: the pointer is
  // only one way in; the button's focus covers keyboards and touch.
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
        onBlur={close}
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
        role="tooltip"
        className="fixed m-0 max-w-sm rounded-md border border-rock-200 bg-surface px-3 py-2 text-left text-xs text-rock-800 shadow-lg"
      >
        {children}
      </div>
    </>
  );
}
