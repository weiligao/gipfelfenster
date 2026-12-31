"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatMeters } from "@/lib/format";
import { gradeIn } from "@/lib/grades";
import { fill, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import type { Sourced } from "@/lib/sourced";
import { tourPagePath, type TourSearch } from "@/lib/tour-search";
import type { Variant } from "@/lib/tours/summary";
import { climbNoteText, ClimbValue } from "./ClimbValue";
import type { RouteMark } from "./map/colors";
import { FavoriteButton } from "./FavoriteButton";
import { MissingValue } from "./MissingValue";
import { RatingNote } from "./RatingNote";
import { dayValues } from "./TourDetails";
import { TitleText } from "./TitleText";
import { RouteNumber } from "./TourLinks";
import { VariantValues } from "./VariantValues";

const cell = "py-2 pr-4 align-top";
const wide = "hidden md:table-cell";
/** As in the list, the descent needs more room. */
const wider = "hidden min-[900px]:table-cell";

export interface RouteRow {
  route: Variant;
  /** Its number on the map. */
  mark: RouteMark;
  /** Whether it is there before one asks for all. */
  isShown: boolean;
}

export interface TableContext {
  search: Pick<TourSearch, "date" | "from">;
  withTravel: boolean;
  withWeather: boolean;
  messages: Messages;
}

/** The columns' widths, the same in each of the page's tables, so that they stand below each other; the name takes the rest. */
const widths = {
  grade: "md:w-24",
  meters: "md:w-20",
  travel: "md:w-20",
  weather: "md:w-18",
  conditions: "md:w-24",
};

/** Other tours, to compare them by the values the list has: some first, and all, in the same order, when one asks for them. */
export function RoutesTable({
  id,
  rows,
  keepsPlace = false,
  search,
  withTravel,
  withWeather,
  messages,
}: {
  /** Tells its notes from those of the page's other tables: a tour can be in several. */
  id: string;
  rows: readonly RouteRow[];
  /** Whether the page stays where it is when one chooses a tour, to compare further. */
  keepsPlace?: boolean;
} & TableContext) {
  const text = messages.tour;
  /** Once all are shown, the first row that added. */
  const [firstAdded, setFirstAdded] = useState<number | null>(null);
  const all = firstAdded !== null;
  const body = useRef<HTMLTableSectionElement>(null);
  const meters = (value: Sourced<number> | null) => (value ? formatMeters(value.value, messages.intlLocale) : null);
  const added = rows.findIndex(({ isShown }) => !isShown);
  useEffect(() => {
    if (firstAdded !== null) {
      // The button that had the focus is gone: on to the first tour it added.
      body.current?.children[firstAdded]?.querySelector("a")?.focus();
    }
  }, [firstAdded]);
  return (
    <>
      <table className="w-full max-w-4xl md:table-fixed text-left text-sm text-rock-800">
        <thead>
          <tr className="border-b border-rock-200 text-xs text-rock-600">
            <th scope="col" className={`${cell} font-medium`}>
              {text.title}
            </th>
            <th scope="col" className={`${cell} ${wide} ${widths.grade} font-medium`}>
              {text.grade}
            </th>
            <th scope="col" className={`${cell} ${wide} ${widths.meters} text-right font-medium`}>
              {text.ascent}
            </th>
            <th scope="col" className={`${cell} ${wider} ${widths.meters} text-right font-medium`}>
              {text.descent}
            </th>
            {withTravel && (
              <th scope="col" className={`${cell} ${wide} ${widths.travel} text-right font-medium`}>
                {text.travel}
              </th>
            )}
            <th scope="col" className={`${cell} ${wide} ${widths.weather} text-center font-medium`}>
              {text.weather}
            </th>
            <th scope="col" className={`${cell} ${wide} ${widths.conditions} text-center font-medium`}>
              {text.conditions}
            </th>
          </tr>
        </thead>
        <tbody ref={body}>
          {rows.map(({ route, mark, isShown }) => {
            if (!isShown && !all) {
              return null;
            }
            const climb = (key: "ascent" | "descent", value: string | null) =>
              value === null ? (
                "–"
              ) : (
                <ClimbValue
                  id={`${id}-${key}-${route.id}`}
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
                    <RouteNumber mark={mark} />
                    <div className="-my-1 -mr-1 -ml-1.5">
                      <FavoriteButton tour={route} messages={messages} />
                    </div>
                    <div className="min-w-0 wrap-break-word">
                      <Link
                        href={localePath(messages.locale, tourPagePath(route.id, search))}
                        prefetch={false}
                        rel="nofollow"
                        scroll={!keepsPlace}
                        className="inline-block min-h-6 text-glacier-600 hover:underline"
                      >
                        <TitleText of={route} messages={messages} />
                      </Link>
                      <VariantValues
                        id={id}
                        route={route}
                        withTravel={withTravel}
                        withWeather={withWeather}
                        messages={messages}
                        className="text-xs text-rock-600 md:hidden"
                      />
                    </div>
                  </div>
                </td>
                <td className={`${cell} ${wide} whitespace-nowrap`}>
                  {route.grade ? gradeIn(messages, route.grade.value) : "–"}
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
                        id={`${id}-travel-${route.id}`}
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
                      id={`${id}-${rating.key}-${route.id}`}
                      label={rating.label}
                      rated={rating.rated}
                      shown={rating.shown}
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
          onClick={() => setFirstAdded(added)}
          className="mt-1 min-h-8 cursor-pointer py-1.5 text-sm text-glacier-600 hover:underline"
        >
          {fill(text.showAll, { count: rows.length })}
        </button>
      )}
    </>
  );
}
