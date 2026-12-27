"use client";

import { useState, type ReactNode } from "react";

/**
 * A table row that ends in a chevron button showing its details in a row underneath, on
 * every width: on phones the details also hold the columns hidden below sm. The row's title opens them too.
 */
export function ExpandableRow({
  id,
  cells,
  details,
  colSpan,
  labels,
}: {
  id: string;
  /** `title` makes the row's title a button that shows and hides the details. */
  cells: (title: (text: string) => ReactNode) => ReactNode;
  details: ReactNode;
  /** Columns the details row spans. */
  colSpan: number;
  labels: { expand: string; collapse: string };
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = `tour-details-${id}`;
  const toggle = () => setExpanded((open) => !open);
  const title = (text: string) => (
    <button
      type="button"
      onClick={toggle}
      aria-expanded={expanded}
      aria-controls={detailsId}
      className="-mt-0.5 min-h-6 cursor-pointer text-left font-medium text-rock-900 hover:underline"
    >
      {text}
    </button>
  );
  return (
    <>
      <tr className="border-b border-rock-100 hover:bg-rock-50">
        {cells(title)}
        {/* The button's middle level with the first line of text (py-3, 20 px line): 44 px on phones, 32 px from sm up. */}
        <td className="w-12 px-1 py-0 text-center align-top sm:py-1.5">
          <button
            type="button"
            onClick={toggle}
            aria-expanded={expanded}
            aria-controls={detailsId}
            aria-label={expanded ? labels.collapse : labels.expand}
            className="inline-flex size-11 cursor-pointer sm:size-8 items-center justify-center rounded text-rock-500 hover:text-rock-700"
          >
            <svg
              aria-hidden="true"
              className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </td>
      </tr>
      <tr id={detailsId} hidden={!expanded} className="border-b border-rock-100 bg-rock-50">
        <td colSpan={colSpan} className="px-4 py-3 sm:px-6 sm:py-4 xl:px-10">
          {details}
        </td>
      </tr>
    </>
  );
}
