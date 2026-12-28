"use client";

import { useEffect, useState } from "react";
import type { Messages } from "@/lib/i18n";

/**
 * Passes on a link to `path` on this site: opens the device's own share dialog or, in a browser that has none, such as
 * Firefox on a computer, or refuses it, copies the link. What came of it shows below, over the page, so nothing moves;
 * the parent is positioned.
 */
export function ShareButton({ path, title, messages }: { path: string; title: string; messages: Messages }) {
  const text = messages.share;
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") {
      return undefined;
    }
    // Sharing again starts over at "idle", which stops the timer of the note before.
    const timer = setTimeout(() => setState("idle"), state === "copied" ? 2000 : 8000);
    return () => clearTimeout(timer);
  }, [state]);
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
    } catch {
      // The browser refuses it, for example inside another app.
      setState("failed");
    }
  };
  return (
    <>
      <button
        type="button"
        onClick={() => void share()}
        aria-label={text.title}
        title={text.title}
        className="inline-flex size-11 cursor-pointer items-center justify-center rounded-md border border-rock-300 bg-surface text-rock-700 hover:bg-rock-100 sm:size-9"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="h-5 w-5 shrink-0"
        >
          <path d="M12 15V3m-4 4 4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
        </svg>
      </button>
      {/* Always there, so screen readers announce its text. */}
      <span
        role="status"
        className={
          state === "idle"
            ? "sr-only"
            : "absolute top-full right-0 z-10 mt-1 w-max max-w-64 rounded-md border border-rock-200 bg-surface px-3 py-1.5 text-sm text-rock-800 shadow-lg"
        }
      >
        {state === "copied" && text.copied}
        {state === "failed" && text.copyFailed}
      </span>
    </>
  );
}
