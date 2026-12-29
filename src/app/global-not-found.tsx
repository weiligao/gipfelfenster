import type { Metadata } from "next";
import { getMessages } from "@/lib/i18n";
import { DEFAULT_LOCALE } from "@/lib/i18n/locales";
import { SiteDocument } from "./components/SiteDocument";
import { StatusPage } from "./components/StatusPage";
import { siteMetadata } from "./seo";

const messages = getMessages(DEFAULT_LOCALE);

// Next answers 404 and adds noindex itself. The title in full: the template only applies to pages below a layout.
export const metadata: Metadata = {
  ...siteMetadata(DEFAULT_LOCALE),
  title: `${messages.notFound.title} — Gipfelfenster`,
};

/** For an address that no route fits. Below the languages, `[lang]/not-found.tsx` answers. */
export default function GlobalNotFound() {
  return (
    <SiteDocument messages={messages}>
      <StatusPage messages={messages} title={messages.notFound.title} text={messages.notFound.text} />
    </SiteDocument>
  );
}
