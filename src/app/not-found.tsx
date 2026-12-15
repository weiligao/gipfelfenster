import Link from "next/link";
import { getMessages } from "@/lib/i18n";
import { BrandHeader } from "./components/BrandHeader";

export default function NotFound() {
  const messages = getMessages("de");
  const text = messages.tourPage;
  return (
    <>
      <BrandHeader messages={messages} />
      <main id="main-content" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-12">
        <h1 className="text-xl font-semibold text-rock-900">{text.notFoundTitle}</h1>
        <p className="text-sm text-rock-700">{text.notFoundText}</p>
        <Link
          href="/"
          className="self-start text-sm text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
        >
          <span aria-hidden="true">← </span>
          {text.back}
        </Link>
      </main>
    </>
  );
}
