"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import type { Locale, Messages } from "@/lib/i18n";
import { rememberLanguageChoice } from "@/lib/i18n/browser-language";
import { LANGUAGE_NAMES, localePath, PUBLIC_LOCALES, withoutLocale } from "@/lib/i18n/locale";

interface Props {
  messages: Messages;
  locales?: readonly Locale[];
}

function Menu({ messages, locales = PUBLIC_LOCALES, query }: Props & { query: string }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const path = withoutLocale(usePathname(), locales);
  useEffect(() => {
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !menu.current?.contains(event.target as Node)) {
        if (menu.current?.open && event instanceof KeyboardEvent) {
          menu.current.querySelector("summary")?.focus();
        }
        menu.current?.removeAttribute("open");
      }
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
    };
  }, []);
  return (
    <details ref={menu} className="group relative ml-auto">
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-md border border-white/40 px-2.5 text-sm text-white hover:border-white focus-visible:outline-white [&::-webkit-details-marker]:hidden">
        <span className="sr-only">{messages.languageMenu.label}: </span>
        {LANGUAGE_NAMES[messages.locale]}
        <svg
          aria-hidden="true"
          viewBox="4 4 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          className="h-2.5 w-2.5 group-open:rotate-180"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </summary>
      <ul className="absolute top-full right-0 z-20 mt-1 min-w-full rounded-md border border-rock-200 bg-surface py-1 text-sm text-rock-800 shadow-lg">
        {locales.map((locale) => (
          <li key={locale}>
            {/* Not <Link>: a new document, so that nothing on the page keeps the old language. */}
            <a
              href={localePath(locale, `${path}${query}`)}
              hrefLang={locale}
              lang={locale}
              aria-current={locale === messages.locale ? "true" : undefined}
              onClick={(event) => {
                rememberLanguageChoice();
                // The server doesn't know the anchor.
                event.currentTarget.hash = window.location.hash;
              }}
              className={`block px-3 py-1.5 whitespace-nowrap hover:bg-rock-100 ${locale === messages.locale ? "font-semibold" : ""}`}
            >
              {LANGUAGE_NAMES[locale]}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

function MenuWithQuery(props: Props) {
  const query = useSearchParams().toString();
  return <Menu {...props} query={query && `?${query}`} />;
}

/** The page in the other languages, with the same filters: links in a menu that opens without JavaScript. Nothing while there is only one. */
export function LanguageMenu({ messages, locales = PUBLIC_LOCALES }: Props) {
  if (locales.length < 2) {
    return null;
  }
  return (
    // The pages built ahead don't know the query.
    <Suspense fallback={<Menu messages={messages} locales={locales} query="" />}>
      <MenuWithQuery messages={messages} locales={locales} />
    </Suspense>
  );
}
