import localFont from "next/font/local";
import type { ReactNode } from "react";
import { getMessages, type Messages } from "@/lib/i18n";
import { PUBLIC_LOCALES } from "@/lib/i18n/locale";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { siteJsonLd } from "../seo";
import "../globals.css";
import { FavoriteNotice } from "./FavoriteNotice";
import { Footer } from "./Footer";
import { LanguageSuggestion } from "./LanguageSuggestion";
import { LocaleProvider } from "./LocaleProvider";
import { Statistics } from "./Statistics";

// Designed for legibility at small sizes and for low-vision readers: suits a dense
// tour table read on a phone outdoors. The variable font's files in src/app/fonts/ are
// Google Fonts' two subsets, kept here so that a build downloads nothing. unicode-range
// is theirs too: the browser takes each character from the file that has it.
const atkinson = localFont({
  src: "../fonts/atkinson-hyperlegible-next-latin.woff2",
  variable: "--font-atkinson",
  weight: "200 800",
  display: "swap",
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

// The metric-matched fallback ("Atkinson Fallback") is declared in globals.css to avoid
// layout shift on swap. It belongs to this second font, so that both files come first.
// No preload: umlauts and French accents are in the first file, and few pages have a
// letter such as "Ł".
const atkinsonExt = localFont({
  src: "../fonts/atkinson-hyperlegible-next-latin-ext.woff2",
  variable: "--font-atkinson-ext",
  weight: "200 800",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  fallback: ["Atkinson Fallback", "Arial", "sans-serif"],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

/** The whole document around a page. */
export function RootDocument({ messages, children }: { messages: Messages; children: ReactNode }) {
  return (
    // suppressHydrationWarning: the theme script below may add data-theme to <html>
    // before React hydrates (this element only; children are still checked).
    <html
      lang={messages.intlLocale}
      className={`${atkinson.variable} ${atkinsonExt.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Restores a stored light/dark choice before the first paint. Safe: a constant
            from src/lib/theme.ts, no user input. */}
        {/* eslint-disable-next-line react/no-danger */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd(messages.locale)).replace(/</g, "\\u003c") }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded focus:bg-surface focus:px-4 focus:py-2 focus:font-semibold focus:text-glacier-700 focus:shadow-lg"
        >
          {messages.common.skipToContent}
        </a>
        {PUBLIC_LOCALES.length > 1 && (
          <LanguageSuggestion
            locale={messages.locale}
            suggestions={Object.fromEntries(
              PUBLIC_LOCALES.map((locale) => [locale, getMessages(locale).languageSuggestion]),
            )}
          />
        )}
        <LocaleProvider messages={messages}>{children}</LocaleProvider>
        <Footer messages={messages} />
        <FavoriteNotice messages={messages} />
        <Statistics />
      </body>
    </html>
  );
}
