import type { Metadata } from "next";
import { lang } from "next/root-params";
import { getMessages } from "@/lib/i18n";
import { DEFAULT_LOCALE, findLocale, PUBLIC_LOCALES } from "@/lib/i18n/locale";
import { StatusPage } from "@/app/components/StatusPage";
import { frameLocale } from "@/app/page-locale";

// Next answers 404 and adds noindex itself.
export async function generateMetadata(): Promise<Metadata> {
  return { title: getMessages(await frameLocale()).notFound.title };
}

/** In the address's language; where it names none, in German with the text in the other languages below. */
export default async function NotFound() {
  const messages = getMessages(await frameLocale());
  const others = findLocale(await lang())
    ? []
    : PUBLIC_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE).map(getMessages);
  return (
    <StatusPage messages={messages} title={messages.notFound.title} text={messages.notFound.text}>
      {others.map(({ locale, notFound }) => (
        <p key={locale} lang={locale} className="mt-2 text-sm leading-relaxed text-rock-700">
          {notFound.title}. {notFound.text}
        </p>
      ))}
    </StatusPage>
  );
}
