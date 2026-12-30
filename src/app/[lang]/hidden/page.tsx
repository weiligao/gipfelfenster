import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { BackToHomeLink } from "@/app/components/BackToHomeLink";
import { BrandHeader } from "@/app/components/BrandHeader";
import { HiddenTours } from "@/app/components/HiddenTours";
import { pageLocale } from "@/app/page-locale";
import { pageMetadata } from "@/app/seo";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { UNKNOWN_LANGUAGE } from "@/lib/tours/titles";
import { hiddenOfVisitor } from "@/server/favorites";

/** The tours the visitor hides, of every tour type. */

export async function generateMetadata() {
  const locale = await pageLocale();
  const { heading: title, metaDescription: description } = getMessages(locale).hidden;
  return pageMetadata({ locale, path: "/hidden", title, description, noindex: true });
}

export default async function HiddenPage() {
  const [locale, requestHeaders] = await Promise.all([pageLocale(), headers()]);
  const messages = getMessages(locale);
  const hidden = await hiddenOfVisitor({ headers: requestHeaders });
  if (hidden === "signedOut") {
    redirect(`${localePath(locale, "/login")}?next=${encodeURIComponent(localePath(locale, "/hidden"))}`);
  }
  return (
    <>
      <BrandHeader messages={messages} />
      <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <BackToHomeLink messages={messages} />
        <HiddenTours
          isPage
          tours={hidden === "failed" ? null : hidden.map((tour) => ({ ...tour, lang: UNKNOWN_LANGUAGE }))}
          messages={messages}
        />
      </main>
    </>
  );
}
