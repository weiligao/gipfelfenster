"use client";

import { useState } from "react";
import type { Messages } from "@/lib/i18n";

/** Copies a link to `path` on this site, and says so for a moment, also to screen readers. */
export function CopyLinkButton({ path, messages }: { path: string; messages: Messages }) {
  const text = messages.tourPage;
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setState("copied");
      setTimeout(() => setState("idle"), 2000);
    } catch {
      // The browser refuses it, for example inside another app.
      setState("failed");
    }
  };
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => void copy()}
        className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md border border-rock-300 bg-surface px-2.5 py-1 text-sm text-rock-700 hover:bg-rock-100"
      >
        <svg
          aria-hidden="true"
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
        {text.copyLink}
      </button>
      <span role="status" className="text-sm text-rock-600">
        {state === "copied" && text.copied}
        {state === "failed" && text.copyFailed}
      </span>
    </span>
  );
}
