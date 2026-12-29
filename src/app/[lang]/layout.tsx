import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getMessages } from "@/lib/i18n";
import { PUBLIC_LOCALES } from "@/lib/i18n/locales";
import { SiteDocument } from "@/app/components/SiteDocument";
import { frameLocale } from "@/app/page-locale";
import { siteMetadata } from "@/app/seo";

export async function generateMetadata(): Promise<Metadata> {
  return siteMetadata(await frameLocale());
}

/** The pages without a search are built once per language. */
export function generateStaticParams() {
  return PUBLIC_LOCALES.map((lang) => ({ lang }));
}

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <SiteDocument messages={getMessages(await frameLocale())}>{children}</SiteDocument>;
}
