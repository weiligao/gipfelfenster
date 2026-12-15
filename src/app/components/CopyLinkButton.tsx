"use client";

import { useState } from "react";

/**
 * Copies a link to this site to the clipboard, and says so for a moment (also to screen
 * readers). `path` is the site's own address, e.g. "/tour/12?date=2026-12-16".
 */
export function CopyLinkButton({
  path,
  labels,
}: {
  path: string;
  labels: { copy: string; accessible: string; copied: string };
}) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        aria-label={labels.accessible}
        onClick={() => {
          void navigator.clipboard.writeText(new URL(path, window.location.origin).href).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          });
        }}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-rock-300 bg-surface px-2.5 py-1 text-sm text-rock-700 hover:bg-rock-100"
      >
        <svg
          aria-hidden="true"
          focusable="false"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-4 w-4 shrink-0"
        >
          <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
          <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
        </svg>
        {labels.copy}
      </button>
      <span role="status" className="text-sm text-rock-600">
        {copied ? labels.copied : ""}
      </span>
    </span>
  );
}
