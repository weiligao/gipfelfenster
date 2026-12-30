import type { Metadata } from "next";
import { APP_URL } from "@/lib/app-url";
import { getMessages, type Locale } from "@/lib/i18n";
import { DEFAULT_LOCALE, localePath, PUBLIC_LOCALES } from "@/lib/i18n/locale";

// Search engine and link preview metadata, the same structure as UtoTouren's seo.ts.

/** Open Graph fields every page shares. */
const siteOpenGraph = (locale: Locale) =>
  ({
    type: "website",
    locale: getMessages(locale).intlLocale.replace("-", "_"),
    siteName: "Gipfelfenster",
  }) satisfies Metadata["openGraph"];

/** The page in every language, for hreflang, with German for all others; undefined while there is only one. */
export function languageAlternates(path: string, locales = PUBLIC_LOCALES): Record<string, string> | undefined {
  if (locales.length < 2) {
    return undefined;
  }
  return {
    ...Object.fromEntries(locales.map((locale) => [locale === "de" ? "de-CH" : locale, localePath(locale, path)])),
    "x-default": localePath(DEFAULT_LOCALE, path),
  };
}

/**
 * The link preview image in a language (npm run generate-og-image). Raise the version when the
 * images change: WhatsApp and others may keep the old one for its address.
 * public/og-image.png, the only image until version 1.33, stays for links shared back then.
 */
const siteImage = (locale: Locale) => `/og-image-${locale}.png?v=1`;
const siteImages = (locale: Locale) => [{ url: siteImage(locale), width: 1200, height: 630, alt: "Gipfelfenster" }];

/** A site path as an absolute URL ("/" is the bare APP_URL, as in the sitemap). */
export function absoluteUrl(path: string): string {
  return path === "/" ? APP_URL : `${APP_URL}${path}`;
}

interface PageMetadataInput {
  locale: Locale;
  /** Path of the page without its language, e.g. "/privacy". Resolved against metadataBase. */
  path: string;
  title: string;
  description: string;
  noindex?: boolean;
}

/**
 * Metadata for a page below the root. Sets the page's own canonical and Open Graph
 * URL: Next would otherwise inherit the root layout's ("/"), marking the page as a
 * copy of the home page. Next replaces a page's `openGraph` whole rather than merging
 * it with the layout's, so the shared fields are repeated here.
 */
export function pageMetadata({ locale, path, title, description, noindex = false }: PageMetadataInput): Metadata {
  const url = localePath(locale, path);
  return {
    title,
    description,
    // Languages only for pages in the index: search engines ignore them elsewhere.
    alternates: { canonical: url, languages: noindex ? undefined : languageAlternates(path) },
    openGraph: { ...siteOpenGraph(locale), images: siteImages(locale), url, title, description },
    ...(noindex ? { robots: { index: false } } : {}),
  };
}

/**
 * The root layout's metadata. Every filtered search is the home page with a query
 * string, so the canonical address without one makes search engines index it once.
 */
export function siteMetadata(locale: Locale): Metadata {
  const m = getMessages(locale).meta;
  const url = localePath(locale, "/");
  return {
    metadataBase: new URL(APP_URL),
    alternates: { canonical: url, languages: languageAlternates("/") },
    title: { default: m.title, template: "%s — Gipfelfenster" },
    description: m.description,
    openGraph: {
      ...siteOpenGraph(locale),
      images: siteImages(locale),
      url,
      title: m.title,
      description: m.description,
    },
    twitter: {
      card: "summary_large_image",
      title: m.title,
      description: m.description,
      images: [siteImage(locale)],
    },
    robots: { index: true, follow: true },
    // Google Search Console, HTML tag method (the same account as UtoTouren).
    verification: { google: "0xh-tgjalWjkz4wb8gMfLw-ANaYUs5C--K7yptojHNw" },
  };
}

/** Structured data (schema.org WebApplication) for the root layout. */
export function siteJsonLd(locale: Locale) {
  const m = getMessages(locale);
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Gipfelfenster",
    url: absoluteUrl(localePath(locale, "/")),
    description: m.meta.description,
    applicationCategory: "SportsApplication",
    operatingSystem: "Any",
    inLanguage: m.intlLocale,
    isAccessibleForFree: true,
    author: { "@type": "Person", name: "Weili Gao", url: "https://github.com/weiligao" },
    offers: { "@type": "Offer", price: "0", priceCurrency: "CHF" },
  };
}
