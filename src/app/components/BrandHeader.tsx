import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { AccountLink } from "./AccountLink";
import { LanguageMenu } from "./LanguageMenu";
import { LinkProgress } from "./LoadingBar";
import { LogoMark } from "./LogoMark";
import { MountainRidges } from "./MountainRidges";

const BRAND_CLASS =
  "inline-flex items-center gap-2 text-2xl font-bold leading-none tracking-tight sm:gap-3 sm:text-[1.75rem]";

/**
 * Night-blue band at the top of every page, with mountain ridges in alpenglow fading in
 * on the right (the same structure as UtoTouren's header, its own backdrop). On the home page the name is the h1,
 * elsewhere it links home. Text on it uses white and night-muted, both above AA contrast.
 */
export function BrandHeader({ messages, isHome = false }: { messages: Messages; isHome?: boolean }) {
  return (
    <header className="relative isolate z-30 overflow-x-clip bg-night text-white">
      <MountainRidges className="absolute inset-0 -z-10 [mask-image:linear-gradient(to_right,transparent,black)] opacity-70 sm:[mask-image:linear-gradient(to_right,transparent_40%,black_67%)] sm:opacity-100" />
      <div className="mx-auto max-w-7xl px-4 py-4 sm:py-5">
        <div className="flex flex-col items-start min-[360px]:flex-row min-[360px]:items-center min-[360px]:justify-between">
          {isHome ? (
            <h1 className={BRAND_CLASS}>
              <LogoMark className="h-9 w-9" />
              Gipfelfenster
            </h1>
          ) : (
            // The accessible name starts with the visible text (WCAG 2.5.3) and says where it leads.
            <Link
              href={localePath(messages.locale, "/")}
              // On Vercel, loading "/" ahead never ends (ARCHITECTURE "Languages").
              prefetch={false}
              aria-label={messages.header.homeLinkLabel}
              className={`${BRAND_CLASS} rounded text-white underline-offset-4 hover:underline focus-visible:outline-white`}
            >
              <LogoMark className="h-9 w-9" />
              Gipfelfenster
              <LinkProgress />
            </Link>
          )}
          {/* The blurred night patch fades the ridges out behind the links, as in UtoTouren; on phones the
              ridges stay below them. Under 360 px the links have their own line whatever the account
              link says, so nothing moves on load. */}
          <div className="relative -mr-2 flex items-center self-end before:absolute before:-inset-x-6 before:-inset-y-3 before:-z-10 before:rounded-full before:bg-night before:blur-md max-sm:before:hidden min-[360px]:self-auto sm:gap-x-2">
            <AccountLink messages={messages} />
            <LanguageMenu messages={messages} />
          </div>
        </div>
        <p className="mt-2 max-w-[90ch] text-sm text-night-muted">{messages.header.tagline}</p>
      </div>
    </header>
  );
}
