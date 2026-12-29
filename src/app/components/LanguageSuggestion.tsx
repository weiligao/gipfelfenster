"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Locale, Messages } from "@/lib/i18n";
import { hasChosenLanguage, preferredSiteLanguage, rememberLanguageChoice } from "@/lib/i18n/browser-language";
import { localePath, withoutLocale } from "@/lib/i18n/locale";

/** Each language's texts, passed on by the server so that the browser doesn't load every dictionary. */
export type Suggestions = Partial<Record<Locale, Messages["languageSuggestion"]>>;

const never = () => () => {};

/**
 * A small bar at the bottom of a page, like UtoTouren's, offering it in the language the browser prefers and written in
 * that language. A suggestion, not a redirect; it doesn't come back once dismissed or once a language is chosen. Pinned
 * to the bottom so appearing after load doesn't shift the page; while it shows, the page keeps scroll space below
 * focused elements so the bar never hides them (WCAG 2.4.11).
 */
export function LanguageSuggestion({ locale, suggestions }: { locale: Locale; suggestions: Suggestions }) {
  const [dismissed, setDismissed] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const locales = Object.keys(suggestions) as Locale[];
  // The server knows neither the browser's languages nor what it stored: nothing there.
  const preferred = useSyncExternalStore(
    never,
    () => (hasChosenLanguage() ? null : preferredSiteLanguage(navigator.languages, locales)),
    () => null,
  );
  const text = preferred && preferred !== locale && !dismissed ? suggestions[preferred] : undefined;
  const shows = text !== undefined;

  useEffect(() => {
    if (!shows || !bar.current) {
      return undefined;
    }
    const { current } = bar;
    const root = document.documentElement;
    // The bar wraps, so its height changes with the width (e.g. a phone rotating).
    const observer = new ResizeObserver(() => {
      root.style.scrollPaddingBottom = `${current.offsetHeight + 24}px`;
    });
    observer.observe(current);
    return () => {
      observer.disconnect();
      root.style.scrollPaddingBottom = "";
    };
  }, [shows]);

  if (!preferred || !text) {
    return null;
  }

  const dismiss = () => {
    rememberLanguageChoice();
    setDismissed(true);
    // The focused button disappears: continue at the main content instead of losing focus to
    // the top (WCAG 2.4.3). Not normally focusable, so no outline and no scroll jump.
    const main = document.getElementById("main-content");
    if (main) {
      main.setAttribute("tabindex", "-1");
      main.style.outline = "none";
      main.focus({ preventScroll: true });
    }
  };

  return (
    <div
      ref={bar}
      role="region"
      aria-label={text.label}
      lang={preferred}
      className="fixed inset-x-4 bottom-4 z-50 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-rock-200 bg-surface px-4 py-3 text-sm text-rock-800 shadow-lg sm:inset-x-auto sm:left-4 sm:max-w-[calc(100vw-2rem)]"
    >
      <p className="min-w-[12rem] flex-1">{text.text}</p>
      <div className="flex items-center gap-2">
        <a
          href={localePath(preferred, "/")}
          hrefLang={preferred}
          onClick={(event) => {
            rememberLanguageChoice();
            // The page and its filters as they are now.
            const { pathname, search, hash } = window.location;
            event.currentTarget.href = localePath(preferred, withoutLocale(pathname, locales) + search + hash);
          }}
          className="rounded-md bg-accent px-3 py-1.5 font-medium text-white hover:bg-accent-strong"
        >
          {text.switch}
        </a>
        <button
          type="button"
          onClick={dismiss}
          className="cursor-pointer rounded-md px-3 py-1.5 font-medium text-rock-700 hover:bg-rock-100"
        >
          {text.dismiss}
        </button>
      </div>
    </div>
  );
}
