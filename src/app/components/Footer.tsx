import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { ACTIVITIES } from "@/lib/tour-search";
import { tourTypePath } from "@/lib/tour-type-pages";
import { ExternalLink } from "./ExternalLink";
import { ThemeSwitcher } from "./ThemeSwitcher";

const REPO = "https://github.com/weiligao/gipfelfenster";
const footerLink = "hover:text-rock-700 hover:underline";

/**
 * Site footer, the same structure as UtoTouren's: the tour types' pages on top, legal links on the left; appearance,
 * version and release notes on the right. The data credits are on the legal page.
 */
export function Footer({ messages }: { messages: Messages }) {
  const text = messages.footer;
  // These pages are in German only; in the other languages the links say so.
  const germanOnly = messages.locale === "de" ? undefined : "de";
  return (
    <footer className="mt-auto border-t border-rock-200">
      <div className="mx-auto max-w-7xl px-4 py-6 text-sm text-rock-600">
        <nav aria-label={text.tourTypes} className="mb-4 border-b border-rock-200 pb-4">
          <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 sm:justify-start">
            {ACTIVITIES.map((activity) => (
              <li key={activity}>
                <Link href={localePath(messages.locale, tourTypePath(activity))} className={footerLink}>
                  {messages.tourTypes[activity]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 sm:justify-start">
            <Link href={localePath(messages.locale, "/privacy")} hrefLang={germanOnly} className={footerLink}>
              {text.privacy}
            </Link>
            <Link href={localePath(messages.locale, "/legal")} hrefLang={germanOnly} className={footerLink}>
              {text.legal}
            </Link>
            <Link href={localePath(messages.locale, "/berechnungen")} className={footerLink}>
              {text.calculations}
            </Link>
            <Link href={localePath(messages.locale, "/mcp")} className={footerLink}>
              {text.mcp}
            </Link>
            <ExternalLink href={REPO} messages={messages} className={footerLink}>
              {text.github}
            </ExternalLink>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-rock-500">
            <ThemeSwitcher text={messages.theme} />
            <span className="tabular-nums">{process.env.NEXT_PUBLIC_APP_VERSION}</span>
            <ExternalLink href={`${REPO}/releases`} messages={messages} className={footerLink}>
              {text.releaseNotes}
            </ExternalLink>
          </div>
        </div>
      </div>
    </footer>
  );
}
