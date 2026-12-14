import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import { ThemeSwitcher } from "./ThemeSwitcher";

const REPO = "https://github.com/weiligao/gipfelfenster";
const footerLink = "hover:text-rock-700 hover:underline";

function ExternalLink({ href, children, messages }: { href: string; children: string; messages: Messages }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={footerLink}>
      {children}
      <span className="sr-only"> {messages.common.opensInNewTab}</span>
    </a>
  );
}

/**
 * Site footer, the same structure as UtoTouren's: legal links on the left; appearance,
 * version and release notes on the right. The data credits are on the legal page.
 */
export function Footer({ messages }: { messages: Messages }) {
  const text = messages.footer;
  return (
    <footer className="mt-auto border-t border-rock-200">
      <div className="mx-auto max-w-7xl px-4 py-6 text-sm text-rock-600">
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 sm:justify-start">
            <Link href="/privacy" className={footerLink}>
              {text.privacy}
            </Link>
            <Link href="/legal" className={footerLink}>
              {text.legal}
            </Link>
            <Link href="/berechnungen" className={footerLink}>
              {text.calculations}
            </Link>
            <ExternalLink href={REPO} messages={messages}>
              {text.github}
            </ExternalLink>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-rock-500">
            <ThemeSwitcher text={messages.theme} />
            <span className="tabular-nums">{process.env.NEXT_PUBLIC_APP_VERSION}</span>
            <ExternalLink href={`${REPO}/releases`} messages={messages}>
              {text.releaseNotes}
            </ExternalLink>
          </div>
        </div>
      </div>
    </footer>
  );
}
