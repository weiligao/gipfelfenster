"use client";

import { useState, useSyncExternalStore } from "react";
import type { Locale, Messages } from "@/lib/i18n";
import { hasChosenLanguage, rememberLanguageChoice } from "@/lib/i18n/language-choice";
import { localePath, preferredLocale, withoutLocale } from "@/lib/i18n/locales";

/** Each language's texts, passed on by the server so that the browser doesn't load every dictionary. */
export type Suggestions = Partial<Record<Locale, Messages["language"]>>;

const never = () => () => {};

/**
 * Above the page, in the browser's language when the page is in another one: a link to the page in that language.
 * It never redirects, and doesn't come back once the visitor closed it or chose a language.
 */
export function LanguageSuggestion({ locale, suggestions }: { locale: Locale; suggestions: Suggestions }) {
  const [closed, setClosed] = useState(false);
  const locales = Object.keys(suggestions) as Locale[];
  // The server knows neither the browser's languages nor what it stored: nothing there.
  const preferred = useSyncExternalStore(
    never,
    () => (hasChosenLanguage() ? undefined : preferredLocale(navigator.languages, locales)),
    () => undefined,
  );
  const text = preferred && suggestions[preferred];
  if (closed || !preferred || !text || preferred === locale) {
    return null;
  }
  return (
    <aside
      lang={preferred}
      aria-label={text.label}
      className="flex items-center justify-center gap-x-2 border-b border-rock-200 bg-surface px-4 py-2 text-sm text-rock-800"
    >
      <div className="flex flex-wrap items-center gap-x-4">
        <p>{text.suggestion}</p>
        <a
          href={localePath(preferred, "/")}
          hrefLang={preferred}
          onClick={(event) => {
            rememberLanguageChoice();
            // The page and its filters as they are now.
            const { pathname, search } = window.location;
            event.currentTarget.href = localePath(preferred, withoutLocale(pathname, locales) + search);
          }}
          className="inline-flex min-h-6 items-center text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
        >
          {text.choose}
        </a>
      </div>
      <button
        type="button"
        aria-label={text.dismiss}
        onClick={() => {
          rememberLanguageChoice();
          setClosed(true);
        }}
        className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-rock-600 hover:bg-rock-100"
      >
        <span aria-hidden="true">✕</span>
      </button>
    </aside>
  );
}
