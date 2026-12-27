"use client";

import type { ReactNode } from "react";
import { formatMeters } from "@/lib/format";
import type { Messages } from "@/lib/i18n";
import { tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import { isClimb } from "@/lib/tours/tour";
import type { OtherRoute, TourSummary } from "@/lib/tours/summary";
import { ExternalLink } from "./ExternalLink";
import { useApplySearch } from "./SearchShell";

const linkClass = "text-glacier-600 hover:underline";

/** A link with a few short facts after it. */
function Entry({ children, facts }: { children: ReactNode; facts: (string | null)[] }) {
  return (
    <li>
      {children}
      {facts.filter((fact) => fact !== null).map((fact) => ` · ${fact}`)}
    </li>
  );
}

/** The other sources' entries of the tour; its own page is the one its title links to. */
export function SimilarTours({ tour, messages }: { tour: TourSummary; messages: Messages }) {
  const text = messages.tour;
  return (
    <ul className="space-y-1 text-rock-800">
      {tour.similar.map(({ url, site, title, grade }) => (
        <Entry key={url} facts={[site, grade && `${text.grade} ${grade.value}`]}>
          <ExternalLink href={url} messages={messages} className={linkClass}>
            {title}
          </ExternalLink>
        </Entry>
      ))}
    </ul>
  );
}

/** What sets a variant apart: ascent, descent and grade, as far as its source gives them. */
export function variantFacts({ ascentM, descentM, grade }: OtherRoute, messages: Messages): string[] {
  const text = messages.tour;
  const meters = (label: string, value: number | undefined) =>
    value === undefined ? null : `${label} ${formatMeters(value, messages.intlLocale)}`;
  return [meters(text.ascent, ascentM?.value), meters(text.descent, descentM?.value), grade?.value ?? null].filter(
    (fact) => fact !== null,
  );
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

/** How a route looks on the map, before its name; the chosen one is thicker. */
export function LineSample({ color, isChosen = false }: { color: string | undefined; isChosen?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 18 10"
      className="mr-1.5 inline-block h-2.5 w-4.5 rounded-sm bg-white align-baseline"
      stroke={color}
      strokeLinecap="round"
      strokeWidth={isChosen ? 5 : 3}
    >
      <path d="M3 5h12" />
    </svg>
  );
}

/** The heading of a tour's variants, or of the other climbs at the same place. */
export function moreRoutesHeading({ activity }: TourSummary, messages: Messages): string {
  const { moreRoutes, moreClimbs } = messages.tour.sections;
  return isClimb(activity) ? moreClimbs : moreRoutes;
}

/** The variants of the tour chosen on the map, to switch to. */
export function MoreRoutes({
  tour,
  search,
  colors,
  onVariant,
  messages,
}: {
  tour: TourSummary;
  search: TourSearch;
  /** Of the lines on the map, by tour. */
  colors: ReadonlyMap<number, string>;
  onVariant: (id: number) => void;
  messages: Messages;
}) {
  return (
    <ul className="space-y-1 text-rock-800">
      {tour.moreRoutes.map((route) => (
        <Entry key={route.id} facts={variantFacts(route, messages)}>
          <LineSample color={colors.get(route.id)} />
          <MapLink id={route.id} search={search} onChoose={onVariant}>
            {route.title}
          </MapLink>
        </Entry>
      ))}
    </ul>
  );
}
