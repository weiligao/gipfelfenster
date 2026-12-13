import type { Metadata } from "next";
import { getMessages } from "@/lib/i18n";

// Search engine and link preview metadata, the same structure as UtoTouren's seo.ts.
// German only, so no language alternates.

/** Public address of the site, for absolute URLs (metadataBase, sitemap, robots). */
export const APP_URL = "https://gipfelfenster.vercel.app";

/** Open Graph fields every page shares. */
const SITE_OPEN_GRAPH = {
  type: "website",
  locale: "de_CH",
  siteName: "Gipfelfenster",
} satisfies Metadata["openGraph"];

/** The site-wide link preview image (public/og-image.png, npm run generate-og-image). */
const SITE_IMAGE = "/og-image.png";
const SITE_IMAGES = [{ url: SITE_IMAGE, width: 1200, height: 630, alt: "Gipfelfenster" }];

interface PageMetadataInput {
  /** Path of the page, e.g. "/privacy". Resolved against metadataBase. */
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
export function pageMetadata({ path, title, description, noindex = false }: PageMetadataInput): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { ...SITE_OPEN_GRAPH, images: SITE_IMAGES, url: path, title, description },
    ...(noindex ? { robots: { index: false } } : {}),
  };
}

/**
 * The root layout's metadata. Every filtered search is the home page with a query
 * string, so the canonical "/" makes search engines index it once.
 */
export function siteMetadata(): Metadata {
  const m = getMessages("de").meta;
  return {
    metadataBase: new URL(APP_URL),
    alternates: { canonical: "/" },
    title: { default: m.title, template: "%s — Gipfelfenster" },
    description: m.description,
    openGraph: { ...SITE_OPEN_GRAPH, images: SITE_IMAGES, url: "/", title: m.title, description: m.description },
    twitter: {
      card: "summary_large_image",
      title: m.title,
      description: m.description,
      images: [SITE_IMAGE],
    },
    robots: { index: true, follow: true },
    // Google Search Console, HTML tag method (the same account as UtoTouren).
    verification: { google: "0xh-tgjalWjkz4wb8gMfLw-ANaYUs5C--K7yptojHNw" },
  };
}

/** Structured data (schema.org WebApplication) for the root layout. */
export function siteJsonLd() {
  const m = getMessages("de");
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Gipfelfenster",
    url: APP_URL,
    description: m.meta.description,
    applicationCategory: "SportsApplication",
    operatingSystem: "Any",
    inLanguage: m.intlLocale,
    isAccessibleForFree: true,
    author: { "@type": "Person", name: "Wei Li Gao", url: "https://github.com/weiligao" },
    offers: { "@type": "Offer", price: "0", priceCurrency: "CHF" },
  };
}
