"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** How the button looks: a text in a line, an icon with its word or icons in a table row, all with a dotted underline, or like the map's zoom buttons. */
const LOOKS = {
  text: "cursor-pointer underline decoration-rock-400 decoration-dotted underline-offset-4",
  // An icon with its word.
  value:
    "-my-0.5 inline-flex min-h-6 cursor-pointer items-center gap-1.5 align-top underline decoration-rock-400 decoration-dotted underline-offset-4",
  // 24 px to tap, but only one 20 px line high in the row, level with its text.
  icon: "-my-0.5 inline-flex h-6 min-w-6 cursor-pointer items-center justify-center align-top",
  // White in dark mode too, like MapLibre's.
  map: "flex size-[29px] cursor-pointer items-center justify-center rounded bg-white text-[#333] shadow-[0_0_0_2px_rgb(0_0_0/0.1)] hover:bg-[#f2f2f2]",
};

/**
 * A note on a button (a toggletip): a click, tap or Enter opens and closes it, never hover or
 * focus, so mouse, touch, keyboard and screen readers get the same. It is a small dialog named
 * `label` with a close button, and may hold links. Escape, the close button, a click outside or
 * focus leaving it closes it. It is a manual popover, so it sits in the top layer and the
 * table's scroll container doesn't clip it; it opens below the button (above it when the window
 * has no room below) and scrolls when it is taller than the window, aligned to its left (`align="start"`) or right edge.
 */
export function Tooltip({
  id,
  trigger,
  look = "text",
  label,
  closeLabel,
  align = "end",
  children,
}: {
  id: string;
  trigger: ReactNode;
  look?: keyof typeof LOOKS;
  /** The dialog's name, e.g. "Reisezeit". */
  label: string;
  /** The close button's text. */
  closeLabel: string;
  align?: "start" | "end";
  children: ReactNode;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  function place() {
    const anchor = button.current;
    const element = tip.current;
    if (!anchor || !element) {
      return;
    }
    const rect = anchor.getBoundingClientRect();
    // Below the button, or above it when the window has no room below but more above; always inside the window.
    const height = element.offsetHeight;
    const above = rect.bottom + 4 + height > window.innerHeight - 8 && rect.top > window.innerHeight - rect.bottom;
    const top = above ? rect.top - 4 - height : rect.bottom + 4;
    element.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
    // Opens towards the side with room: from the button's left edge to the right ("start"),
    // or right-aligned to the left ("end", for columns near the table's right edge).
    const left = align === "start" ? rect.left : rect.right - element.offsetWidth;
    element.style.left = `${Math.max(8, Math.min(left, window.innerWidth - element.offsetWidth - 8))}px`;
  }

  function open() {
    setShown(true);
    tip.current?.showPopover();
  }

  // Also when its content changes, as the map's layers do with their legends.
  useLayoutEffect(() => {
    if (shown) {
      place();
    }
  });

  function hide() {
    setShown(false);
    tip.current?.hidePopover();
  }

  /** Close and give focus back to the button. */
  function dismiss() {
    hide();
    button.current?.focus();
  }

  // While it is open: Escape, a click outside and focus leaving the button and the note close it.
  useEffect(() => {
    if (!shown) {
      return;
    }
    const inside = (target: EventTarget | null) =>
      target instanceof Node && [button.current, tip.current].some((element) => element?.contains(target));
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // Only the note: the map's card, which it can be in, closes on Escape too.
        event.stopPropagation();
        dismiss();
      }
    };
    const outside = (event: Event) => {
      if (!inside(event.target)) {
        hide();
      }
    };
    document.addEventListener("keydown", escape, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("keydown", escape, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  });

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-expanded={shown}
        aria-controls={id}
        onClick={shown ? hide : open}
        className={LOOKS[look]}
      >
        {look === "icon" ? (
          // A border, as text decoration doesn't reach an icon.
          <span className="flex border-b border-dotted border-rock-500 pb-0.5">{trigger}</span>
        ) : (
          trigger
        )}
      </button>
      <div
        ref={tip}
        id={id}
        popover="manual"
        role="dialog"
        aria-label={label}
        className="fixed m-0 max-h-[calc(100dvh-1rem)] max-w-sm overflow-y-auto rounded-md border border-rock-200 bg-surface px-3 py-2 text-left text-xs font-normal whitespace-normal text-rock-800 shadow-lg"
      >
        <button
          type="button"
          onClick={dismiss}
          aria-label={closeLabel}
          className="float-right -mt-1 -mr-2 ml-2 flex h-6 w-6 cursor-pointer items-center justify-center rounded text-rock-500 hover:bg-rock-100 hover:text-rock-800"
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
        {children}
      </div>
    </>
  );
}
