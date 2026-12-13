import type { ReactNode } from "react";
import { getMessages } from "@/lib/i18n";

/** A link in (German) text that opens in a new tab and says so to screen readers. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
    >
      {children}
      <span className="sr-only"> {getMessages("de").common.opensInNewTab}</span>
    </a>
  );
}
