import type { ReactNode } from "react";
import { getMessages, type Messages } from "@/lib/i18n";
import { PUBLIC_LOCALES } from "@/lib/i18n/locales";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { FONT_VARIABLES } from "../fonts/fonts";
import { siteJsonLd } from "../seo";
import "../globals.css";
import { Footer } from "./Footer";
import { LanguageSuggestion } from "./LanguageSuggestion";
import { LocaleProvider } from "./LocaleProvider";
import { Statistics } from "./Statistics";

/** The whole document around a page, for the root layout and for the page of an address that leads nowhere. */
export function SiteDocument({ messages, children }: { messages: Messages; children: ReactNode }) {
  return (
    // suppressHydrationWarning: the theme script below may add data-theme to <html>
    // before React hydrates (this element only; children are still checked).
    <html lang={messages.intlLocale} className={`${FONT_VARIABLES} h-full antialiased`} suppressHydrationWarning>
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
            suggestions={Object.fromEntries(PUBLIC_LOCALES.map((locale) => [locale, getMessages(locale).language]))}
          />
        )}
        <LocaleProvider messages={messages}>{children}</LocaleProvider>
        <Footer messages={messages} />
        <Statistics />
      </body>
    </html>
  );
}
