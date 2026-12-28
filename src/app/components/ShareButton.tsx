"use client";

import { useState } from "react";
import type { Messages } from "@/lib/i18n";

/**
 * Passes on a link to `path` on this site: opens the device's own share dialog or, in a browser that has none, such as
 * Firefox on a computer, or refuses it, copies the link.
 */
export function ShareButton({ path, title, messages }: { path: string; title: string; messages: Messages }) {
  const text = messages.share;
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const share = async () => {
    setState("idle");
    const url = new URL(path, window.location.origin).href;
    // TypeScript takes it for granted.
    if (Reflect.has(navigator, "share")) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // The visitor closed the dialog without choosing.
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      setTimeout(() => setState("idle"), 2000);
    } catch {
      // The browser refuses it, for example inside another app.
      setState("failed");
    }
  };
  return (
    <div className="flex flex-wrap items-center">
      <button
        type="button"
        onClick={() => void share()}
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
          <path d="M12 15V3m-4 4 4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
        </svg>
        {text.title}
      </button>
      {/* Always there, so screen readers announce its text; empty it takes no room. */}
      <span role="status" className={`text-sm text-rock-600 ${state === "idle" ? "" : "ml-2"}`}>
        {state === "copied" && text.copied}
        {state === "failed" && text.copyFailed}
      </span>
    </div>
  );
}
