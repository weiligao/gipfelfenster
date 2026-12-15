import Link from "next/link";
import type { Messages } from "@/lib/i18n";

/**
 * "Zurück zu Gipfelfenster", with a left arrow, above the title of pages without tours
 * (privacy, legal), where the logo link in the header band alone isn't an obvious way back.
 * A tour's page uses it too, back to the list of its day.
 */
export function BackToHomeLink({
  messages,
  href = "/",
  label = messages.header.backToHome,
  className = "mb-6",
}: {
  messages: Messages;
  href?: string;
  label?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`group ${className} inline-flex items-center gap-1.5 text-sm font-medium text-glacier-600 underline-offset-4 hover:underline`}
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
      {label}
    </Link>
  );
}
