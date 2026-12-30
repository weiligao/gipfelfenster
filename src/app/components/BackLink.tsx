import Link from "next/link";
import type { ReactNode } from "react";
import { LinkProgress } from "./LoadingBar";

/** A way back above a page's title, with a left arrow. */
export function BackLink({
  href,
  className = "",
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className={`group inline-flex items-center gap-1.5 text-sm font-medium text-glacier-600 underline-offset-4 hover:underline ${className}`}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-x-0.5 group-focus-visible:-translate-x-0.5"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5M11 18l-6-6 6-6" />
      </svg>
      {children}
      <LinkProgress />
    </Link>
  );
}
