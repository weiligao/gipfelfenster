import type { ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { BackToHomeLink } from "./BackToHomeLink";
import { BrandHeader } from "./BrandHeader";

/**
 * The frame of a text page: header band, back link, title and date. `germanOnly` is for the pages without a
 * translation (privacy, legal): the frame stays in the visitor's language, with a note in it.
 */
export function ContentPage({
  messages,
  title,
  updated,
  germanOnly = false,
  children,
}: {
  messages: Messages;
  title: string;
  updated: string;
  germanOnly?: boolean;
  children: ReactNode;
}) {
  const isForeign = germanOnly && messages.locale !== "de";
  return (
    <>
      <BrandHeader messages={messages} />
      <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <BackToHomeLink messages={messages} />
        {isForeign && (
          <p className="mb-6 rounded-md border border-rock-200 bg-surface px-3 py-2 text-sm text-rock-700">
            {messages.germanOnly.note}
          </p>
        )}
        <div lang={isForeign ? "de-CH" : undefined}>
          <h1 className="mb-2 text-2xl font-bold text-rock-900">{title}</h1>
          <p className="mb-8 text-sm text-rock-500">{updated}</p>
          <div className="space-y-6 text-sm leading-relaxed text-rock-700 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-rock-900 [&_h3]:mt-4 [&_h3]:mb-1 [&_h3]:font-semibold [&_h3]:text-rock-900 [&_li]:ml-5 [&_li]:list-disc [&_p+p]:mt-2 [&_ul]:mt-2 [&_ul]:space-y-1 [&_ul+p]:mt-2">
            {children}
          </div>
        </div>
      </main>
    </>
  );
}
