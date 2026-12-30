"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { gradeIn } from "@/lib/grades";
import { formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import type { Sourced } from "@/lib/sourced";
import { tourPagePath, type TourSearch } from "@/lib/tour-search";
import type { TourWithRoutes } from "@/lib/tours/summary";
import { climbNoteText, ClimbValue } from "./ClimbValue";
import { routeMarks } from "./map/colors";
import { MissingValue } from "./MissingValue";
import { RatingNote } from "./RatingNote";
import { dayValues } from "./TourDetails";
import { RouteNumber } from "./TourLinks";
import { VariantValues } from "./VariantValues";
import { TitleText } from "./TitleText";

const cell = "py-2 pr-4 align-top";
/** Of the variants that aren't on the map. */
const OFF_MAP = "#555555";
const wide = "hidden sm:table-cell";
/** As in the list, the descent needs more room. */
const wider = "hidden min-[900px]:table-cell";

/**
 * A tour's variants, to compare them by the values the list has: those on the map by their number there, and all of
 * them, in the same order, when one asks for them.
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
  // Their places in the whole group, with the tour itself, are their numbers.
  const place = new Map(tour.group.map((id, index) => [id, index]));
  const variants = tour.moreRoutes
    .map((route) => ({ ...route, index: place.get(route.id) ?? 0 }))
    .sort((a, b) => a.index - b.index);
  const marks = routeMarks(tour.id, tour.group);
  const added = variants.findIndex(({ id }) => !marks.has(id));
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
          {variants.map((route) => {
            const mark = marks.get(route.id);
            if (!mark && !all) {
              return null;
            }
            const climb = (key: "ascent" | "descent", value: string | null) =>
              value === null ? (
                "–"
              ) : (
                <ClimbValue
                  id={`variant-${key}-${route.id}`}
                  label={text[key]}
                  value={value}
                  note={climbNoteText(route, key, messages)}
                  messages={messages}
                />
              );
            const { travelTime, noTravel, ratings } = dayValues(route, withWeather, messages);
            return (
              <tr key={route.id} className="border-b border-rock-100">
                <td className={cell}>
                  <div className="flex items-start gap-2">
                    <RouteNumber mark={mark ?? { number: route.index + 1, color: OFF_MAP }} />
                    <div className="min-w-0">
                      <Link
                        href={localePath(messages.locale, tourPagePath(route.id, search))}
                        prefetch={false}
                        rel="nofollow"
                        // The table stays in view to compare further.
                        scroll={false}
                        className="inline-block min-h-6 text-glacier-600 hover:underline"
                      >
                        <TitleText of={route} messages={messages} />
                      </Link>
                      <VariantValues
                        route={route}
                        withTravel={withTravel}
                        withWeather={withWeather}
                        messages={messages}
                        className="text-xs text-rock-600 sm:hidden"
                      />
                    </div>
                  </div>
                </td>
                <td className={`${cell} ${wide} whitespace-nowrap`}>
                  {route.grade ? gradeIn(messages.locale, route.grade.value) : "–"}
                </td>
                <td className={`${cell} ${wide} text-right whitespace-nowrap tabular-nums`}>
                  {climb("ascent", meters(route.ascentM))}
                </td>
                <td className={`${cell} ${wider} text-right whitespace-nowrap tabular-nums`}>
                  {climb("descent", meters(route.descentM))}
                </td>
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
                    <RatingNote
                      id={`variant-${rating.key}-${route.id}`}
                      label={rating.label}
                      rated={rating.rated}
                      missing={rating.missing}
                      messages={messages}
                    />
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
          {fill(text.showAll, { count: variants.length })}
        </button>
      )}
    </>
  );
}
