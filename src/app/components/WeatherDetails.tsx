import { Fragment, type ReactNode } from "react";
import type { ConditionsCause } from "@/lib/conditions/rating";
import { formatAsOf, formatMeters, formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Rated, RatingReason } from "@/lib/ratings";
import type { Sourced } from "@/lib/sourced";
import { forecastPageUrl } from "@/lib/sources/meteoswiss/forecast-page";
import type { WeatherCause } from "@/lib/weather/rating";
import { sky } from "@/lib/weather/summary";
import type { WeatherPointDay } from "@/lib/weather/day";
import type { TourWeather } from "@/lib/weather/tour";
import { ExternalLink } from "./ExternalLink";
import { MissingIcon, RatingIcon, SkyIcon, ValueIcon, WaypointIcon, type ValueKind } from "./WeatherIcons";

/**
 * What a tour's weather and conditions ratings rest on, in the tour's details: a line per
 * rating with its reasons, and one table of the values at each waypoint (weather for the
 * morning and the afternoon, snow for the day) with when the forecast was made and, per
 * waypoint, a link to MeteoSwiss's forecast for it or for the village nearby.
 */

/** The page that explains travel time and ratings. */
export const CALCULATIONS_PATH = "/berechnungen";

type Point = Pick<WeatherPointDay, "kind" | "name" | "elevationM">;
type Cause = WeatherCause | ConditionsCause;

function elevation(point: Point, messages: Messages) {
  return point.elevationM === null ? "" : formatMeters(point.elevationM, messages.intlLocale);
}

function pointName(point: Point, messages: Messages) {
  const text = messages.tour;
  return fill(text.point, {
    kind: text.pointKinds[point.kind],
    name: point.name,
    elevation: elevation(point, messages),
  }).replace(/, $/, "");
}

function reasonText(reason: RatingReason<Cause>, messages: Messages) {
  const value = reason.value === null ? "" : formatNumber(reason.value, messages.intlLocale);
  return fill(messages.tour.at, {
    what: fill(messages.tour.causes[reason.cause], { value }),
    point: pointName(reason.point, messages),
  });
}

/** The rating word and its main reason, e.g. "Schlecht: Böen 78 km/h (Pass Oberalppass, 2'044 m)". */
export function ratingSummary(rated: Rated<Cause>, messages: Messages) {
  const word = messages.tour.ratings[rated.rating];
  const [main] = rated.reasons;
  return main ? `${word}: ${reasonText(main, messages)}` : word;
}

/**
 * One rating in the details: icon, label, word and reasons (on the same line when there is
 * one, as a list below when there are more), or why the rating is missing.
 */
export function RatingLine({
  label,
  rated,
  missing,
  messages,
}: {
  label: string;
  rated: Rated<Cause> | null;
  /** Why there is no rating; shown when `rated` is null. */
  missing: string;
  messages: Messages;
}) {
  const reasons = rated?.reasons ?? [];
  let rest = missing;
  if (rated) {
    rest = reasons.length === 1 ? ratingSummary(rated, messages) : messages.tour.ratings[rated.rating];
  }
  return (
    <div>
      <p className="flex items-center gap-2">
        {rated ? <RatingIcon rating={rated.rating} /> : <MissingIcon label={messages.tour.missing} />}
        <span>
          <span className="font-semibold">{label}</span> {rest}
        </span>
      </p>
      {reasons.length > 1 && (
        <ul className="mt-0.5 list-disc space-y-0.5 pl-11">
          {reasons.map((reason) => (
            <li key={`${reason.cause}-${reason.point.name}-${reason.half}`}>{reasonText(reason, messages)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function number(value: number | null, messages: Messages): ReactNode {
  if (value === null) {
    return (
      <>
        <span aria-hidden="true">–</span>
        <span className="sr-only">{messages.common.unknown}</span>
      </>
    );
  }
  return formatNumber(value, messages.intlLocale);
}

const cell = "w-9 px-1 py-1 text-center align-middle";
/** The wide table's values, a little wider apart than on phones. */
const wideCell = "w-12 px-1.5 py-1 text-center align-middle";
/** The first snow column: a line marks where the weather ends. */
const snowStart = "border-l border-rock-200";
/** Where a group of columns starts in the wide table. */
const groupStart = "border-l border-rock-200 pl-2";

type Column = { key: string; icon: ValueKind | "sky"; label: string };

function ColumnHeading({
  column,
  wide = false,
  className = "",
}: {
  column: Column;
  wide?: boolean;
  className?: string;
}) {
  return (
    <th scope="col" title={column.label} className={`${wide ? wideCell : cell} font-normal ${className}`}>
      {column.icon === "sky" ? (
        <span className="sr-only">{column.label}</span>
      ) : (
        <span className="inline-flex justify-center">
          <ValueIcon kind={column.icon} label={column.label} />
        </span>
      )}
    </th>
  );
}

/** A waypoint's icon, name and elevation, and below them the link to its MeteoSwiss forecast. */
function WaypointName({ point, messages }: { point: WeatherPointDay; messages: Messages }) {
  const text = messages.tour;
  const page = point.forecastPage;
  const language = messages.intlLocale.startsWith("de") ? "de" : "en";
  return (
    <span className="flex items-center gap-1.5">
      <span className="shrink-0">
        <WaypointIcon kind={point.kind} label={text.pointKinds[point.kind]} />
      </span>
      <span>
        <span className="block font-medium">
          {point.name}
          {point.elevationM !== null && (
            <>
              , <span className="whitespace-nowrap">{elevation(point, messages)}</span>
            </>
          )}
        </span>
        {page && (
          <ExternalLink
            href={forecastPageUrl(page.place, language)}
            messages={messages}
            className="font-normal text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
          >
            {fill(text.forecastLink, { place: page.locality ?? point.name })}
          </ExternalLink>
        )}
      </span>
    </span>
  );
}

function SkyCell({
  code,
  messages,
  wide = false,
  className = "",
}: {
  code: number;
  messages: Messages;
  wide?: boolean;
  className?: string;
}) {
  const pointSky = sky(code);
  const label = messages.tour.sky[pointSky];
  return (
    <td className={`${wide ? wideCell : cell} ${className}`} title={label}>
      <span className="inline-flex justify-center">
        <SkyIcon sky={pointSky} />
      </span>
      <span className="sr-only">{label}</span>
    </td>
  );
}

/**
 * The values at each waypoint: weather for the morning and the afternoon, snow for the day,
 * and when the forecast was made. From sm up one row per waypoint, with a group of columns
 * each for the morning, the afternoon and the snow; below sm, where that is too wide, a row
 * with the waypoint's name, then a row each for the morning and the afternoon. Only one of the
 * two tables is displayed. The avalanche danger will be one more column.
 */
export function WaypointTable({ weather, messages }: { weather: Sourced<TourWeather>; messages: Messages }) {
  const text = messages.tour;
  const weatherColumns: Column[] = [
    { key: "sky", icon: "sky", label: text.columns.sky },
    { key: "precipitation", icon: "precipitation", label: text.columns.precipitation },
    { key: "gust", icon: "gust", label: text.columns.gust },
    { key: "chill", icon: "chill", label: text.columns.chill },
  ];
  const snowColumns: Column[] = [
    { key: "snowDepth", icon: "snowDepth", label: text.columns.snowDepth },
    { key: "freshSnow", icon: "freshSnow", label: text.columns.freshSnow },
  ];
  const halves = [
    { label: text.halves.morning, group: text.weatherHalves.morning },
    { label: text.halves.afternoon, group: text.weatherHalves.afternoon },
  ];
  const points = weather.value.points;
  const key = (point: WeatherPointDay) => `${point.kind}-${point.name}-${point.elevationM}`;
  return (
    <div className="space-y-3 sm:w-fit sm:max-w-full">
      {/* sm and up: one row per waypoint. */}
      <table className="hidden border-collapse text-left tabular-nums sm:table">
        <thead>
          <tr className="text-rock-500">
            <td />
            {[...halves.map((half) => half.group), text.conditions].map((heading, index) => (
              <th
                key={heading}
                scope="colgroup"
                colSpan={index < 2 ? weatherColumns.length : snowColumns.length}
                className={`${groupStart} pb-3 text-center font-medium`}
              >
                {heading}
              </th>
            ))}
          </tr>
          <tr className="text-rock-500">
            <td />
            {[0, 1].map((half) =>
              weatherColumns.map((column, index) => (
                <ColumnHeading
                  key={`${half}-${column.key}`}
                  column={column}
                  className={index === 0 ? groupStart : ""}
                />
              )),
            )}
            {snowColumns.map((column, index) => (
              <ColumnHeading key={column.key} column={column} wide className={index === 0 ? groupStart : ""} />
            ))}
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={key(point)} className="border-t border-rock-200 text-rock-700">
              <th scope="row" className="min-w-56 py-1.5 pr-6 text-left align-middle font-normal text-rock-800">
                <WaypointName point={point} messages={messages} />
              </th>
              {point.day.halves.map((values, half) => (
                <Fragment key={half}>
                  <SkyCell code={values.code} messages={messages} wide className={groupStart} />
                  <td className={wideCell}>{number(values.precipitationMm, messages)}</td>
                  <td className={wideCell}>{number(values.gustKmh, messages)}</td>
                  <td className={wideCell}>{number(values.windChillC, messages)}</td>
                </Fragment>
              ))}
              <td className={`${wideCell} ${groupStart}`}>{number(point.day.snowDepthCm, messages)}</td>
              <td className={wideCell}>{number(point.day.freshSnowCm, messages)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* Below sm: the name on its own row, then the morning and the afternoon. */}
      <table className="w-full border-collapse text-left tabular-nums sm:hidden">
        <thead>
          <tr className="text-rock-500">
            <td />
            {weatherColumns.map((column) => (
              <ColumnHeading key={column.key} column={column} />
            ))}
            {snowColumns.map((column, index) => (
              <ColumnHeading key={column.key} column={column} className={index === 0 ? snowStart : ""} />
            ))}
          </tr>
        </thead>
        {points.map((point) => (
          <tbody key={key(point)} className="border-t border-rock-200">
            <tr>
              <th
                scope="rowgroup"
                colSpan={1 + weatherColumns.length + snowColumns.length}
                className="pt-1.5 pb-0.5 text-left align-top font-normal text-rock-800"
              >
                <WaypointName point={point} messages={messages} />
              </th>
            </tr>
            {point.day.halves.map((values, half) => {
              const label = halves[half];
              return (
                <tr key={label?.label} className="text-rock-700">
                  <th scope="row" className="py-1 pr-2 pl-6 align-middle font-normal whitespace-nowrap">
                    {label?.label}
                  </th>
                  <SkyCell code={values.code} messages={messages} />
                  <td className={cell}>{number(values.precipitationMm, messages)}</td>
                  <td className={cell}>{number(values.gustKmh, messages)}</td>
                  <td className={cell}>{number(values.windChillC, messages)}</td>
                  {half === 0 && (
                    <>
                      <td rowSpan={2} className={`${cell} ${snowStart}`}>
                        {number(point.day.snowDepthCm, messages)}
                      </td>
                      <td rowSpan={2} className={cell}>
                        {number(point.day.freshSnowCm, messages)}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
      <p className="text-rock-500 sm:text-right">
        {fill(text.forecastSource, { time: formatAsOf(weather.asOf, messages.intlLocale) })}
      </p>
    </div>
  );
}
