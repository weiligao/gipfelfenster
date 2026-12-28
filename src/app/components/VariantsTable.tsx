"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Sourced } from "@/lib/sourced";
import { tourPagePath, type TourSearch } from "@/lib/tour-search";
import type { TourWithRoutes } from "@/lib/tours/summary";
import { routeMarks } from "./map/colors";
import { MissingValue } from "./MissingValue";
import { RatingNote } from "./RatingNote";
import { dayValues } from "./TourDetails";
import { RouteNumber } from "./TourLinks";

const cell = "py-2 pr-4 align-top";
/** Of the variants that aren't on the map. */
const OFF_MAP = "#555555";
const wide = "hidden sm:table-cell";
/** As in the list, the descent needs more room. */
const wider = "hidden min-[900px]:table-cell";

/**
 * A tour next to its variants, to compare them by the values the list has: those on the map by their number there, and all of them, in the same
 * order, when one asks for them.
 */
export function VariantsTable({
  tour,
  search,
  withTravel,
  withWeather,
  messages,
}: {
  tour: TourWithRoutes;
  search: Pick<TourSearch, "date" | "from">;
  withTravel: boolean;
  withWeather: boolean;
  messages: Messages;
}) {
  const text = messages.tour;
  const [all, setAll] = useState(false);
  const body = useRef<HTMLTableSectionElement>(null);
  const meters = (value: Sourced<number> | null) => (value ? formatMeters(value.value, messages.intlLocale) : null);
  const own = { ...tour, grade: tour.grade?.value.label ?? null };
  const others = tour.moreRoutes.map((route) => ({ ...route, grade: route.grade?.value ?? null }));
  const place = new Map(tour.group.map((id, index) => [id, index]));
  const group = [own, ...others].sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0));
  const marks = routeMarks(tour.id, tour.group);
  const added = group.findIndex(({ id }) => !marks.has(id));
  useEffect(() => {
    if (all) {
      // The button that had the focus is gone: on to the first variant it added.
      body.current?.children[added]?.querySelector("a")?.focus();
    }
  }, [all, added]);
  return (
    <>
      <table className="w-full max-w-4xl text-left text-sm text-rock-800">
        <thead>
          <tr className="border-b border-rock-200 text-xs text-rock-600">
            <th scope="col" className={`${cell} font-medium`}>
              {text.title}
            </th>
            <th scope="col" className={`${cell} ${wide} font-medium`}>
              {text.grade}
            </th>
            <th scope="col" className={`${cell} ${wide} text-right font-medium`}>
              {text.ascent}
            </th>
            <th scope="col" className={`${cell} ${wider} text-right font-medium`}>
              {text.descent}
            </th>
            {withTravel && (
              <th scope="col" className={`${cell} ${wide} text-right font-medium`}>
                {text.travel}
              </th>
            )}
            <th scope="col" className={`${cell} ${wide} text-center font-medium`}>
              {text.weather}
            </th>
            <th scope="col" className={`${cell} ${wide} text-center font-medium`}>
              {text.conditions}
            </th>
          </tr>
        </thead>
        <tbody ref={body}>
          {group.map((route, index) => {
            const mark = marks.get(route.id);
            if (!mark && !all) {
              return null;
            }
            const isShown = route.id === tour.id;
            const [ascent, descent] = [meters(route.ascentM), meters(route.descentM)];
            const { travelTime, noTravel, ratings } = dayValues(route, withWeather, messages);
            const facts = [
              route.grade,
              ascent && `${text.ascent} ${ascent}`,
              descent && `${text.descent} ${descent}`,
              withTravel && travelTime && `${text.travel} ${travelTime}`,
            ].filter(Boolean);
            const note = ({ key, label, rated, missing }: (typeof ratings)[number], at: string) => (
              <RatingNote
                id={`variant-${key}-${route.id}${at}`}
                label={label}
                rated={rated}
                missing={missing}
                messages={messages}
              />
            );
            return (
              <tr key={route.id} className={`border-b border-rock-100 ${isShown ? "bg-rock-50 font-semibold" : ""}`}>
                <td className={cell}>
                  <span className="flex items-start gap-2">
                    <RouteNumber mark={mark ?? { number: index + 1, color: OFF_MAP }} />
                    <span className="min-w-0">
                      {isShown ? (
                        <span aria-current="page">{route.title}</span>
                      ) : (
                        <Link
                          href={tourPagePath(route.id, search)}
                          prefetch={false}
                          rel="nofollow"
                          // The table stays in view to compare further.
                          scroll={false}
                          className="inline-block min-h-6 text-glacier-600 hover:underline"
                        >
                          {route.title}
                        </Link>
                      )}
                      <span className="block text-xs font-normal text-rock-600 sm:hidden">{facts.join(" · ")}</span>
                      <span className="flex flex-wrap gap-x-4 text-xs font-normal text-rock-600 sm:hidden">
                        {ratings.map((rating) => (
                          <span key={rating.key} className="inline-flex min-h-6 items-center gap-1">
                            {rating.label} {note(rating, "-phone")}
                          </span>
                        ))}
                      </span>
                    </span>
                  </span>
                </td>
                <td className={`${cell} ${wide} whitespace-nowrap`}>{route.grade ?? "–"}</td>
                <td className={`${cell} ${wide} text-right whitespace-nowrap tabular-nums`}>{ascent ?? "–"}</td>
                <td className={`${cell} ${wider} text-right whitespace-nowrap tabular-nums`}>{descent ?? "–"}</td>
                {withTravel && (
                  <td className={`${cell} ${wide} text-right whitespace-nowrap tabular-nums`}>
                    {travelTime ?? (
                      <MissingValue
                        id={`variant-travel-${route.id}`}
                        label={text.travel}
                        reason={noTravel}
                        messages={messages}
                      />
                    )}
                  </td>
                )}
                {ratings.map((rating) => (
                  <td key={rating.key} className={`${cell} ${wide} text-center`}>
                    {note(rating, "")}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {added !== -1 && !all && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="mt-1 min-h-8 cursor-pointer py-1.5 text-sm text-glacier-600 hover:underline"
        >
          {fill(text.showAll, { count: group.length })}
        </button>
      )}
    </>
  );
}
