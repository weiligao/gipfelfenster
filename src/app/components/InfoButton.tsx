import type { ReactNode } from "react";

/**
 * A small "i" button that toggles a note (a toggletip). Uses the HTML popover attribute:
 * opens on click, tap or Enter, closes with Escape or a click outside, no JavaScript.
 */
export function InfoButton({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={label}
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-rock-300 text-xs font-semibold text-rock-600 hover:border-rock-400"
      >
        i
      </button>
      <div
        id={id}
        popover="auto"
        role="note"
        className="m-auto max-w-sm rounded-md border border-rock-200 bg-surface p-4 text-sm text-rock-800 shadow-lg backdrop:bg-black/20"
      >
        {children}
      </div>
    </>
  );
}
