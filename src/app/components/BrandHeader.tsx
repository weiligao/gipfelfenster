import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { AccountLink } from "./AccountLink";
import { LanguageMenu } from "./LanguageMenu";
import { LogoMark } from "./LogoMark";
import { MountainRidges } from "./MountainRidges";

const BRAND_CLASS = "inline-flex items-center gap-3 text-[1.75rem] font-bold leading-none tracking-tight";

/**
 * Night-blue band at the top of every page, with mountain ridges in alpenglow fading in
 * on the right (the same structure as UtoTouren's header, its own backdrop). On the home page the name is the h1,
 * elsewhere it links home. Text on it uses white and night-muted, both above AA contrast.
 */
export function BrandHeader({ messages, isHome = false }: { messages: Messages; isHome?: boolean }) {
  return (
    <header className="relative isolate z-30 bg-night text-white">
      <MountainRidges className="absolute inset-y-0 right-0 -z-10 h-full w-full [mask-image:linear-gradient(to_right,transparent,black_45%)] opacity-40 sm:w-3/5 sm:opacity-100" />
      <div className="mx-auto max-w-7xl px-4 py-4 sm:py-5">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
          {isHome ? (
            <h1 className={BRAND_CLASS}>
              <LogoMark className="h-9 w-9" />
              Gipfelfenster
            </h1>
          ) : (
            // The accessible name starts with the visible text (WCAG 2.5.3) and says where it leads.
            <Link
              href={localePath(messages.locale, "/")}
              aria-label={messages.header.homeLinkLabel}
              className={`${BRAND_CLASS} rounded text-white underline-offset-4 hover:underline focus-visible:outline-white`}
            >
              <LogoMark className="h-9 w-9" />
              Gipfelfenster
            </Link>
          )}
          <LanguageMenu messages={messages} />
        </div>
        <div className="mt-2 flex items-end justify-between gap-4">
          <p className="max-w-[90ch] text-sm text-night-muted">{messages.header.tagline}</p>
          <AccountLink messages={messages} />
        </div>
      </div>
    </header>
  );
}
