import type { ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { de } from "@/lib/i18n/de";
import { sourcePage } from "@/lib/i18n/source-page";

/** The default look: a link in running text. */
const TEXT_LINK = "text-glacier-600 underline underline-offset-2 hover:text-glacier-800";

/** The arrow out of a box that marks every link opening a new tab. */
function ExternalIcon() {
  return (
    <svg
      aria-hidden="true"
      className="mb-0.5 ml-1 inline h-3 w-3 shrink-0"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
      />
    </svg>
  );
}

/**
 * A link that opens in a new tab: the external-link icon after its text, and "opens in a new
 * tab" for screen readers. Every such link goes through here (ESLint forbids `target="_blank"`
 * elsewhere), so they all look and sound the same, and lead to the page in the visitor's language.
 */
export function ExternalLink({
  href,
  children,
  className = TEXT_LINK,
  label,
  hint,
  messages = de,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  /** An accessible name in place of the text, e.g. "Kürzeste Hinfahrt auf sbb.ch". */
  label?: string;
  /** More for screen readers after the text, e.g. "auf Camptocamp". */
  hint?: string;
  /** Left out on the content pages in German. */
  messages?: Messages;
}) {
  const newTab = messages.common.opensInNewTab;
  return (
    <a
      href={sourcePage(href, messages.locale)}
      // eslint-disable-next-line no-restricted-syntax -- the one place that opens new tabs.
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label === undefined ? undefined : `${label} ${newTab}`}
      className={className}
    >
      {children}
      {label === undefined && <span className="sr-only"> {hint === undefined ? newTab : `${hint} ${newTab}`}</span>}
      {/* Word joiners on both sides, in a span that doesn't wrap: browsers may break a
          line after an inline SVG, which left the icon or the punctuation after the link
          (a period after the link) on a line of its own. */}
      <span className="leading-none whitespace-nowrap">
        {"\u2060"}
        <ExternalIcon />
        {"\u2060"}
      </span>
    </a>
  );
}
