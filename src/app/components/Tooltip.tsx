"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * A tooltip on a button: opens on hover and keyboard focus, stays open while the pointer is
 * on it, closes on leaving, blur or Escape, wherever focus is (WCAG 1.4.13). It is a manual popover, so it sits
 * in the top layer and the table's scroll container doesn't clip it; it opens below the
 * button (above it when the window has no room below), aligned to its left (`align="start"`)
 * or right edge.
 *
 * With links in it (`interactive`) it is a toggletip instead: hover and focus don't open it; a
 * click, tap or Enter on the button opens and closes it, as a small dialog named `label` with a
 * close button. Escape, the close button, a click outside or focus leaving it closes it. It is
 * not a `tooltip` role, which may hold no focusable content.
 */
export function Tooltip({
  id,
  trigger,
  interactive = false,
  label,
  closeLabel,
  align = "end",
  children,
}: {
  id: string;
  trigger: ReactNode;
  interactive?: boolean;
  /** The dialog's name, e.g. "Reisezeit"; interactive tooltips only. */
  label?: string;
  /** The close button's text; interactive tooltips only. */
  closeLabel?: string;
  align?: "start" | "end";
  children: ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const closing = useRef<number | undefined>(undefined);
  // An interactive tooltip's state; a plain one is only the popover's.
  const [shown, setShown] = useState(false);
  // An open plain tooltip: Escape closes it even when focus isn't on its button, as when the
  // pointer opened it. Listening only while it is open, as a table has many.
  const escapeAnywhere = useRef((event: KeyboardEvent) => {
    if (event.key === "Escape") {
      window.clearTimeout(closing.current);
      tip.current?.hidePopover();
      document.removeEventListener("keydown", escapeAnywhere.current);
    }
  });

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
    if (!interactive) {
      document.addEventListener("keydown", escapeAnywhere.current);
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
    if (interactive) {
      hide();
    } else {
      close();
    }
  }

  /** Close a plain tooltip, after a short delay so the pointer can move onto it. */
  function close() {
    window.clearTimeout(closing.current);
    closing.current = window.setTimeout(() => {
      tip.current?.hidePopover();
      document.removeEventListener("keydown", escapeAnywhere.current);
    }, 100);
  }

  function hide() {
    window.clearTimeout(closing.current);
    setShown(false);
    tip.current?.hidePopover();
  }

  /** Close and give focus back to the button. */
  function dismiss() {
    hide();
    button.current?.focus();
  }

  // Focus inside the tooltip (its links): leaving it closes it, Escape closes it and returns
  // to the button.
  useEffect(() => {
    const element = tip.current;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismiss();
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
    const escape = escapeAnywhere.current;
    return () => document.removeEventListener("keydown", escape);
  }, []);

  // A plain tooltip: hovering the button or the tooltip keeps it open. Plain listeners: the
  // pointer is only one way in; the button's focus covers keyboards.
  useEffect(() => {
    if (interactive) {
      return;
    }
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

  // An open toggletip: a click outside the button and the tooltip closes it.
  useEffect(() => {
    if (!shown) {
      return;
    }
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !button.current?.contains(target) && !tip.current?.contains(target)) {
        hide();
      }
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  });

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-describedby={interactive ? undefined : id}
        aria-expanded={interactive ? shown : undefined}
        aria-controls={interactive ? id : undefined}
        onFocus={interactive ? undefined : open}
        onBlur={(event) => leave(event.nativeEvent)}
        onClick={() => {
          if (!interactive) {
            return;
          }
          if (shown) {
            hide();
          } else {
            setShown(true);
            open();
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            dismiss();
          }
        }}
        className={
          interactive
            ? "cursor-pointer underline decoration-rock-400 decoration-dotted underline-offset-4"
            : // An icon in a table row: one line high and centered in it, level with the row's text.
              "inline-flex h-lh cursor-default items-center align-top"
        }
      >
        {trigger}
      </button>
      <div
        ref={tip}
        id={id}
        popover="manual"
        role={interactive ? "dialog" : "tooltip"}
        aria-label={interactive ? label : undefined}
        className="fixed m-0 max-w-sm rounded-md border border-rock-200 bg-surface px-3 py-2 text-left text-xs font-normal text-rock-800 shadow-lg"
      >
        {interactive && (
          <button
            type="button"
            onClick={dismiss}
            aria-label={closeLabel}
            className="float-right -mt-1 -mr-2 ml-2 flex h-6 w-6 items-center justify-center rounded text-rock-500 hover:bg-rock-100 hover:text-rock-800"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        )}
        {children}
      </div>
    </>
  );
}
