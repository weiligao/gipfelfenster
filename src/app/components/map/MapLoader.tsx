"use client";

import dynamic from "next/dynamic";
import type { Messages } from "@/lib/i18n";
import type { TourSearch } from "@/lib/tour-search";
import type { ShownForecast } from "@/lib/weather/maps";

/** The map library is large and only runs in the browser: it loads when someone opens the map. */
const TourMap = dynamic(() => import("./TourMap").then((module) => module.TourMap), {
  ssr: false,
  loading: () => <div aria-busy="true" className="h-[70svh] min-h-96 bg-rock-100" />,
});

export function MapLoader({
  search,
  withTravel,
  withWeather,
  forecast,
  bulletin,
  messages,
}: {
  search: TourSearch;
  withTravel: boolean;
  withWeather: boolean;
  forecast: ShownForecast | null;
  bulletin: ShownForecast | null;
  messages: Messages;
}) {
  return (
    <>
      <noscript>
        <p className="px-4 py-12 text-center text-sm text-rock-700">{messages.map.needsJavaScript}</p>
      </noscript>
      <TourMap
        search={search}
        withTravel={withTravel}
        withWeather={withWeather}
        forecast={forecast}
        bulletin={bulletin}
        messages={messages}
      />
    </>
  );
}
