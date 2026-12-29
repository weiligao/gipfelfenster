import type { ReactNode } from "react";
import { getMessages } from "@/lib/i18n";
import { frameLocale } from "@/app/page-locale";
import { BrandHeader } from "@/app/components/BrandHeader";
import { TourPageMap } from "@/app/components/map/TourPageMap";

/** Keeps the map while one switches between the variants of a tour. */
export default async function TourLayout({ children }: { children: ReactNode }) {
  const messages = getMessages(await frameLocale());
  return (
    <>
      <BrandHeader messages={messages} />
      <main id="main-content" className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-6">
        <TourPageMap messages={messages}>{children}</TourPageMap>
      </main>
    </>
  );
}
