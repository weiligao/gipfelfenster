"use client";

import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import type { TourWithRoutes } from "@/lib/tours/summary";
import type { RouteMark } from "./map/colors";
import { VariantValues } from "./VariantValues";
import { TitleText } from "./TitleText";

/** Like the lines on the map: filled, or an edge in the line's style. */
const NUMBER_STYLES: Record<RouteMark["kind"], string> = {
  variant: "border-white text-white",
  previous: "border-dotted bg-white ring-1 ring-white",
  next: "border-dashed bg-white ring-1 ring-white",
};

/** A route's number, on its line and before its name in the card and the tables; the chosen one's is larger. */
export function RouteNumber({ mark, isChosen = false }: { mark: RouteMark; isChosen?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={mark.kind === "variant" ? { backgroundColor: mark.color } : { borderColor: mark.color, color: mark.color }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 font-semibold tabular-nums ${NUMBER_STYLES[mark.kind]} ${isChosen ? "h-7 w-7 text-sm" : "h-5.5 w-5.5 text-xs"}`}
    >
      {mark.number}
    </span>
  );
}

/** The variants of the tour chosen on the map, to switch to, by their number. */
export function MoreRoutes({
  tour,
  search,
  marks,
  withTravel,
  withWeather,
  onVariant,
  messages,
}: {
  tour: TourWithRoutes;
  search: TourSearch;
  /** Of the routes on the map, by tour. */
  marks: ReadonlyMap<number, RouteMark>;
  withTravel: boolean;
  withWeather: boolean;
  onVariant: (id: number) => void;
  messages: Messages;
}) {
  const numbered = tour.moreRoutes
    .flatMap((route) => {
      const mark = marks.get(route.id);
      return mark ? [{ route, mark }] : [];
    })
    .sort((a, b) => a.mark.number - b.mark.number);
  return (
    <ul className="space-y-1.5 text-rock-800">
      {numbered.map(({ route, mark }) => (
        <li key={route.id} className="flex items-start gap-1.5">
          <RouteNumber mark={mark} />
          <div className="min-w-0 py-0.5">
            {/* Its address on the map, for a new tab; otherwise the map just switches to it. */}
            <a
              href={localePath(messages.locale, `/${tourSearchQuery({ ...search, view: "map", tour: route.id })}`)}
              onClick={(event) => {
                if (!event.metaKey && !event.ctrlKey && !event.shiftKey) {
                  event.preventDefault();
                  onVariant(route.id);
                }
              }}
              className="text-glacier-600 hover:underline"
            >
              <TitleText of={route} messages={messages} />
            </a>
            <VariantValues
              id="variant"
              route={route}
              withTravel={withTravel}
              withWeather={withWeather}
              messages={messages}
              className=""
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
