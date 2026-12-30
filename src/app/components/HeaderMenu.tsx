"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** What a menu's entries look like, links and buttons. */
export const MENU_ENTRY = "block w-full px-3 py-1.5 text-left whitespace-nowrap hover:bg-rock-100";

/** A menu in the header band that opens without JavaScript. Escape, a click elsewhere and following one of its links close it. */
export function HeaderMenu({ label, children }: { label: ReactNode; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = () => menu.current?.removeAttribute("open");
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && menu.current?.open) {
        menu.current.querySelector("summary")?.focus();
        close();
      }
    };
    const onPointer = (event: Event) => {
      if (!menu.current?.contains(event.target as Node)) {
        close();
      }
    };
    // A link to the page one is on leaves the header as it is.
    const onClick = (event: Event) => {
      if (event.target instanceof Element && event.target.closest("a") && menu.current?.contains(event.target)) {
        close();
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("click", onClick);
    };
  }, []);
  return (
    <details ref={menu} className="group relative">
      <summary className="inline-flex min-h-6 cursor-pointer list-none items-center gap-1.5 rounded px-2 py-1 text-sm font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-white [&::-webkit-details-marker]:hidden">
        {label}
        <svg
          aria-hidden="true"
          viewBox="4 4 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          className="h-2.5 w-2.5 group-open:rotate-180"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </summary>
      <ul className="absolute top-full right-2 z-20 mt-1 min-w-full rounded-md border border-rock-200 bg-surface py-1 text-sm text-rock-800 shadow-lg">
        {children}
      </ul>
    </details>
  );
}
