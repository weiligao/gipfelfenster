"use client";

import dynamic from "next/dynamic";
import type { Messages } from "@/lib/i18n";
import type { TourSearch } from "@/lib/tour-search";

/** The map library is large and only runs in the browser: it loads when someone opens the map. */
const TourMap = dynamic(() => import("./TourMap").then((module) => module.TourMap), {
  ssr: false,
  loading: () => <div aria-busy="true" className="h-[70svh] min-h-96 bg-rock-100" />,
});

export function MapLoader({
  search,
  withTravel,
  withWeather,
  messages,
}: {
  search: TourSearch;
  withTravel: boolean;
  withWeather: boolean;
  messages: Messages;
}) {
  return (
    <>
      <noscript>
        <p className="px-4 py-12 text-center text-sm text-rock-700">{messages.map.needsJavaScript}</p>
      </noscript>
      <TourMap search={search} withTravel={withTravel} withWeather={withWeather} messages={messages} />
    </>
  );
}
