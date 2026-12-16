import type { ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { BackToHomeLink } from "./BackToHomeLink";
import { BrandHeader } from "./BrandHeader";

/** The frame of a text page (privacy, legal): header band, back link, title and date. */
export function ContentPage({
  messages,
  title,
  updated,
  children,
}: {
  messages: Messages;
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <>
      <BrandHeader messages={messages} />
      <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <BackToHomeLink messages={messages} />
        <h1 className="mb-2 text-2xl font-bold text-rock-900">{title}</h1>
        <p className="mb-8 text-sm text-rock-500">{updated}</p>
        <div className="space-y-6 text-sm leading-relaxed text-rock-700 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-rock-900 [&_h3]:mt-4 [&_h3]:mb-1 [&_h3]:font-semibold [&_h3]:text-rock-900 [&_li]:ml-5 [&_li]:list-disc [&_p+p]:mt-2 [&_ul]:mt-2 [&_ul]:space-y-1 [&_ul+p]:mt-2">
          {children}
        </div>
      </main>
    </>
  );
}
