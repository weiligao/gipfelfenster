"use client";

import { useLinkStatus } from "next/link";
import { createPortal } from "react-dom";
import { useMessages } from "./LocaleProvider";

/** A bar along the top of the window while another page loads. In <body>, as a closed menu would hide it. */
export function LoadingBar() {
  const { results } = useMessages();
  return createPortal(
    <div
      role="progressbar"
      aria-label={results.loading}
      // The night line below keeps it visible on light pages.
      className="fixed inset-x-0 top-0 z-50 h-1.5 origin-left animate-[loading-bar_10s_ease-out_100ms_both] border-b-2 border-night bg-sun"
    />,
    document.body,
  );
}

/** Goes inside a <Link>: the bar from the click until the page is there. */
export function LinkProgress() {
  const { pending } = useLinkStatus();
  return pending && <LoadingBar />;
}
