import type { ComponentProps } from "react";

/** A choice whose chevron stands as far from the edge as the × of the station field (`StationField`). */
export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return (
    <span className="relative inline-flex max-w-full">
      <select
        {...props}
        className={`w-full cursor-pointer appearance-none rounded-md border border-rock-200 bg-surface py-1 pr-8 pl-2 text-sm text-rock-800 hover:border-rock-300 ${className}`}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 flex w-8 items-center justify-center text-rock-500"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </span>
    </span>
  );
}
