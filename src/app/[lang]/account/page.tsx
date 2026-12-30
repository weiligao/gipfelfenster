import { BackToHomeLink } from "@/app/components/BackToHomeLink";
import { BrandHeader } from "@/app/components/BrandHeader";
import { AccountPanel } from "@/app/components/AccountPanel";
import { pageLocale } from "@/app/page-locale";
import { pageMetadata } from "@/app/seo";
import { getMessages } from "@/lib/i18n";

export async function generateMetadata() {
  const locale = await pageLocale();
  const { title, metaDescription: description } = getMessages(locale).account;
  return pageMetadata({ locale, path: "/account", title, description, noindex: true });
}

export default async function AccountPage() {
  const messages = getMessages(await pageLocale());
  return (
    <>
      <BrandHeader messages={messages} />
      <main id="main-content" className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
        <BackToHomeLink messages={messages} />
        <h1 className="mb-6 text-2xl font-bold text-rock-900">{messages.account.title}</h1>
        <AccountPanel messages={messages} />
      </main>
    </>
  );
}
