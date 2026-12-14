"use client";

import { useState, type ReactNode } from "react";

/**
 * A table row that ends in a chevron button showing its details in a row underneath,
 * like UtoTouren's table on phones. The details hold the columns hidden below sm and,
 * with `wideDetails`, more that doesn't fit in a row; without it, the chevron only
 * shows below sm.
 */
export function ExpandableRow({
  id,
  cells,
  details,
  colSpan,
  wideDetails,
  labels,
}: {
  id: string;
  cells: ReactNode;
  details: ReactNode;
  /** Columns the details row spans. */
  colSpan: number;
  /** Whether the details hold anything from sm up. */
  wideDetails: boolean;
  labels: { expand: string; collapse: string };
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = `tour-details-${id}`;
  return (
    <>
      <tr className="border-b border-rock-100 hover:bg-rock-50">
        {cells}
        <td className={`w-12 px-1 py-1 text-center align-top ${wideDetails ? "" : "sm:hidden"}`}>
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            aria-expanded={expanded}
            aria-controls={detailsId}
            aria-label={expanded ? labels.collapse : labels.expand}
            className="inline-flex size-11 cursor-pointer items-center justify-center rounded text-rock-500 hover:text-rock-700"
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
      <tr
        id={detailsId}
        hidden={!expanded}
        className={`border-b border-rock-100 bg-rock-50 ${wideDetails ? "" : "sm:hidden"}`}
      >
        <td colSpan={colSpan} className="px-4 py-3">
          {details}
        </td>
      </tr>
    </>
  );
}
