import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { getMessages } from "@/lib/i18n";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import { Footer } from "./components/Footer";
import { siteJsonLd, siteMetadata } from "./seo";
import "./globals.css";

const messages = getMessages("de");

// The same font as UtoTouren, built for legibility at small sizes. next/font downloads it
// at build time and serves it from this site: visitors make no request to Google.
const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin", "latin-ext"],
  display: "swap",
  adjustFontFallback: false,
  fallback: ["Atkinson Fallback", "Arial", "sans-serif"],
});

export const metadata: Metadata = siteMetadata();

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    // suppressHydrationWarning: the theme script below may add data-theme to <html>
    // before React hydrates (this element only; children are still checked).
    <html lang="de-CH" className={`${atkinson.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Restores a stored light/dark choice before the first paint. Safe: a constant
            from src/lib/theme.ts, no user input. */}
        {/* eslint-disable-next-line react/no-danger */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd()).replace(/</g, "\\u003c") }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded focus:bg-surface focus:px-4 focus:py-2 focus:font-semibold focus:text-glacier-700 focus:shadow-lg"
        >
          {messages.common.skipToContent}
        </a>
        {children}
        <Footer messages={messages} />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
