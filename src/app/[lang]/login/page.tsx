import { Suspense } from "react";
import { BackToHomeLink } from "@/app/components/BackToHomeLink";
import { BrandHeader } from "@/app/components/BrandHeader";
import { LoginForm } from "@/app/components/LoginForm";
import { pageLocale } from "@/app/page-locale";
import { pageMetadata } from "@/app/seo";
import { getMessages } from "@/lib/i18n";

export async function generateMetadata() {
  const locale = await pageLocale();
  const { title, metaDescription: description } = getMessages(locale).auth;
  return pageMetadata({ locale, path: "/login", title, description, noindex: true });
}

export default async function LoginPage() {
  const messages = getMessages(await pageLocale());
  return (
    <>
      <BrandHeader messages={messages} />
      <main id="main-content" className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
        <BackToHomeLink messages={messages} />
        <h1 className="mb-2 text-2xl font-bold text-rock-900">{messages.auth.title}</h1>
        <p className="mb-8 text-rock-700">{messages.auth.intro}</p>
        {/* The form reads `?next=` in the browser. */}
        <Suspense>
          <LoginForm messages={messages} />
        </Suspense>
      </main>
    </>
  );
}
