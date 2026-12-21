import type { ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { BackToHomeLink } from "./BackToHomeLink";
import { BrandHeader } from "./BrandHeader";

/** The frame of a page that stands in for another (not found, error): title, one line, a way on. */
export function StatusPage({
  messages,
  title,
  text,
  children,
}: {
  messages: Messages;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <>
      <BrandHeader messages={messages} />
      <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <BackToHomeLink messages={messages} />
        <h1 className="mb-2 text-2xl font-bold text-rock-900">{title}</h1>
        <p className="text-sm leading-relaxed text-rock-700">{text}</p>
        {children}
      </main>
    </>
  );
}
