import type { Metadata } from "next";
import { lang } from "next/root-params";
import { getMessages } from "@/lib/i18n";
import { findLocale } from "@/lib/i18n/locale";
import { StatusPage } from "@/app/components/StatusPage";
import { frameLocale } from "@/app/page-locale";

// Next answers 404 and adds noindex itself.
export async function generateMetadata(): Promise<Metadata> {
  return { title: getMessages(await frameLocale()).notFound.title };
}

/** In the address's language; where it names none, in German with the English text below, like UtoTouren's. */
export default async function NotFound() {
  const messages = getMessages(await frameLocale());
  const { notFound: english } = getMessages("en");
  return (
    <StatusPage messages={messages} title={messages.notFound.title} text={messages.notFound.text}>
      {!findLocale(await lang()) && (
        <p lang="en" className="mt-2 text-sm leading-relaxed text-rock-700">
          {english.title}. {english.text}
        </p>
      )}
    </StatusPage>
  );
}
