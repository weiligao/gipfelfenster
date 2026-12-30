"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import type { Locale, Messages } from "@/lib/i18n";
import { rememberLanguageChoice } from "@/lib/i18n/browser-language";
import { LANGUAGE_NAMES, localePath, PUBLIC_LOCALES, withoutLocale } from "@/lib/i18n/locale";
import { HeaderMenu, MENU_ENTRY } from "./HeaderMenu";
import { LoadingBar } from "./LoadingBar";

interface Props {
  messages: Messages;
  locales?: readonly Locale[];
}

function Menu({ messages, locales = PUBLIC_LOCALES, query }: Props & { query: string }) {
  const path = withoutLocale(usePathname(), locales);
  const [isLeaving, setIsLeaving] = useState(false);
  useEffect(() => {
    // The browser's Back can show this page again as it was left.
    const onShow = () => setIsLeaving(false);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  return (
    <HeaderMenu
      label={
        <>
          <span className="sr-only">{messages.languageMenu.label}: </span>
          <span className="max-sm:sr-only">{LANGUAGE_NAMES[messages.locale]}</span>
          <span aria-hidden="true" className="uppercase sm:hidden">
            {messages.locale}
          </span>
        </>
      }
    >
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
              const opensElsewhere = event.metaKey || event.ctrlKey || event.shiftKey;
              setIsLeaving(!opensElsewhere && locale !== messages.locale);
            }}
            className={`${MENU_ENTRY} ${locale === messages.locale ? "font-semibold" : ""}`}
          >
            {LANGUAGE_NAMES[locale]}
          </a>
        </li>
      ))}
      {isLeaving && <LoadingBar />}
    </HeaderMenu>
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
