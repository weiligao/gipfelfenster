"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { tourPagePath, type TourSearch } from "@/lib/tour-search";
import type { ShownTour } from "./RouteMap";

type Shown = ShownTour & Pick<TourSearch, "date" | "from">;

const ShowContext = createContext<(tour: Shown) => void>(() => {});

/** The map library is large and only runs in the browser, so the page doesn't wait for it. */
const RouteMap = dynamic(() => import("./RouteMap").then((module) => module.RouteMap), {
  ssr: false,
  loading: () => <div aria-busy="true" className="h-full bg-rock-100" />,
});

/** The map above the tour pages. It belongs to their layout, so it stays when one switches to a variant. */
export function TourPageMap({ messages, children }: { messages: Messages; children: ReactNode }) {
  const router = useRouter();
  const [shown, setShown] = useState<Shown | null>(null);
  const show = (id: number) => {
    if (shown) {
      // At once, without waiting for its page.
      setShown({ ...shown, id, notices: "" });
      router.push(localePath(messages.locale, tourPagePath(id, shown)), { scroll: false });
    }
  };
  return (
    <ShowContext value={useCallback((tour: Shown) => setShown(tour), [])}>
      <div className="relative h-[45svh] min-h-72 overflow-hidden rounded-lg border border-rock-200 bg-rock-100">
        <noscript>
          <p className="p-4 text-sm text-rock-700">{messages.tourPage.mapNeedsJavaScript}</p>
        </noscript>
        {shown && <RouteMap tour={shown} onVariant={show} messages={messages} />}
      </div>
      {children}
    </ShowContext>
  );
}

/** Tells the map which tour the page shows. */
export function ShowOnMap({ id, activity, routeIds, notices, forecast, bulletin, date, from }: Shown) {
  const show = use(ShowContext);
  const routes = routeIds.join();
  useEffect(() => {
    show({
      id,
      activity,
      routeIds: routes ? routes.split(",").map(Number) : [],
      notices,
      forecast,
      bulletin,
      date,
      from,
    });
  }, [show, id, activity, routes, notices, forecast, bulletin, date, from]);
  return null;
}
