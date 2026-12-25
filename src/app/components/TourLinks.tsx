"use client";

import type { ReactNode } from "react";
import { formatMeters } from "@/lib/format";
import type { Messages } from "@/lib/i18n";
import { tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import type { TourSummary } from "@/lib/tours/summary";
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

/** The other routes to the tour's target, each opening on the map. */
export function MoreRoutes({
  tour,
  search,
  onChoose,
  messages,
}: {
  tour: TourSummary;
  search: TourSearch;
  onChoose?: (id: number) => void;
  messages: Messages;
}) {
  const apply = useApplySearch();
  const text = messages.tour;
  const meters = (label: string, value: number | undefined) =>
    value === undefined ? null : `${label} ${formatMeters(value, messages.intlLocale)}`;
  return (
    <ul className="space-y-1 text-rock-800">
      {tour.moreRoutes.map(({ id, title, ascentM, descentM, grade }) => {
        const query = tourSearchQuery({ ...search, view: "map", tour: id });
        return (
          <Entry
            key={id}
            facts={[meters(text.ascent, ascentM?.value), meters(text.descent, descentM?.value), grade?.value ?? null]}
          >
            <a
              href={`/${query}`}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey) {
                  return;
                }
                event.preventDefault();
                apply(query, { step: true });
                onChoose?.(id);
              }}
              className={linkClass}
            >
              {title}
            </a>
          </Entry>
        );
      })}
    </ul>
  );
}
