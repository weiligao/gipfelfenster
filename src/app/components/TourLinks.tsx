"use client";

import type { ReactNode } from "react";
import { formatMeters } from "@/lib/format";
import type { Messages } from "@/lib/i18n";
import { tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import { isClimb } from "@/lib/tours/tour";
import type { OtherRoute, TourSummary } from "@/lib/tours/summary";
import type { RouteMark } from "./map/colors";
import { useApplySearch } from "./SearchShell";

const linkClass = "text-glacier-600 hover:underline";

/** What sets a variant apart: its source, and ascent, descent and grade as far as that gives them. */
export function variantFacts({ site, ascentM, descentM, grade }: OtherRoute, messages: Messages): string[] {
  const text = messages.tour;
  const meters = (label: string, value: number | undefined) =>
    value === undefined ? null : `${label} ${formatMeters(value, messages.intlLocale)}`;
  return [
    site,
    meters(text.ascent, ascentM?.value),
    meters(text.descent, descentM?.value),
    grade?.value ?? null,
  ].filter((fact) => fact !== null);
}

/** Opens a tour on the map, without loading the page anew. */
export function MapLink({
  id,
  search,
  onChoose,
  children,
}: {
  id: number;
  search: TourSearch;
  /** On the map itself, instead of opening it. */
  onChoose?: (id: number) => void;
  children: ReactNode;
}) {
  const apply = useApplySearch();
  const query = tourSearchQuery({ ...search, view: "map", tour: id });
  return (
    <a
      href={`/${query}`}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) {
          return;
        }
        event.preventDefault();
        if (onChoose) {
          onChoose(id);
        } else {
          apply(query, { step: true });
        }
      }}
      className={linkClass}
    >
      {children}
    </a>
  );
}

/** A route's number, on its line and before its name in the card; the chosen one's is larger. */
export function RouteNumber({ mark, isChosen = false }: { mark: RouteMark; isChosen?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: mark.color }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 border-white font-semibold text-white tabular-nums ${isChosen ? "h-7 w-7 text-sm" : "h-5.5 w-5.5 text-xs"}`}
    >
      {mark.number}
    </span>
  );
}

/** The heading of a tour's variants, or of the other climbs at the same place. */
export function moreRoutesHeading({ activity }: TourSummary, messages: Messages): string {
  const { moreRoutes, moreClimbs } = messages.tour.sections;
  return isClimb(activity) ? moreClimbs : moreRoutes;
}

/** The variants of the tour chosen on the map, to switch to, by their number. */
export function MoreRoutes({
  tour,
  search,
  marks,
  onVariant,
  messages,
}: {
  tour: TourSummary;
  search: TourSearch;
  /** Of the routes on the map, by tour. */
  marks: ReadonlyMap<number, RouteMark>;
  onVariant: (id: number) => void;
  messages: Messages;
}) {
  const numbered = tour.moreRoutes
    .map((route) => ({ route, mark: marks.get(route.id) }))
    .sort((a, b) => (a.mark?.number ?? 0) - (b.mark?.number ?? 0));
  return (
    <ul className="space-y-1.5 text-rock-800">
      {numbered.map(({ route, mark }) => (
        <li key={route.id} className="flex items-start gap-1.5">
          {mark && <RouteNumber mark={mark} />}
          <span className="min-w-0 py-0.5">
            <MapLink id={route.id} search={search} onChoose={onVariant}>
              {route.title}
            </MapLink>
            {variantFacts(route, messages).map((fact) => ` · ${fact}`)}
          </span>
        </li>
      ))}
    </ul>
  );
}
