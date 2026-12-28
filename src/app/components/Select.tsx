import type { ComponentProps } from "react";
import { FIELD, FIELD_END } from "./field";

/** A dropdown with our own chevron: browsers place theirs differently, some right at the border. */
export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return (
    <span className="relative inline-flex max-w-full">
      <select {...props} className={`${FIELD} cursor-pointer appearance-none ${className}`} />
      <span aria-hidden="true" className={`${FIELD_END} pointer-events-none`}>
        {/* Cut to the chevron, so no empty space adds to the distance. */}
        <svg className="h-2.5 w-2.5" fill="none" viewBox="4 4 16 16" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </span>
    </span>
  );
}
