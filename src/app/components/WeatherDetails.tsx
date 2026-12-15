import type { ReactNode } from "react";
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
import { RatingIcon, SkyIcon, ValueIcon, WaypointIcon, type ValueKind } from "./WeatherIcons";

/**
 * What a tour's weather and conditions ratings rest on, in the tour's details row: the
 * verdict with its reasons, a table of the values at each waypoint, and a footer with when
 * the forecast was made and a link to MeteoSwiss's local forecast for the tour's start.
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

function Verdict({ rated, messages }: { rated: Rated<Cause>; messages: Messages }) {
  return (
    <div className="flex items-start gap-2">
      <RatingIcon rating={rated.rating} />
      <div>
        <p className="font-semibold">{messages.tour.ratings[rated.rating]}</p>
        {rated.reasons.length > 0 && (
          <ul className="mt-0.5 space-y-0.5">
            {rated.reasons.map((reason) => (
              <li key={`${reason.cause}-${reason.point.name}-${reason.half}`}>{reasonText(reason, messages)}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** When the forecast was made, and MeteoSwiss's local forecast for the tour's start. */
function Footer({ weather, messages }: { weather: Sourced<TourWeather>; messages: Messages }) {
  const place = weather.value.forecastPlace;
  const language = messages.intlLocale.startsWith("de") ? "de" : "en";
  return (
    <p className="border-t border-rock-200 pt-1.5 text-rock-500">
      {fill(messages.tour.asOf, { time: formatAsOf(weather.asOf, messages.intlLocale) })}
      {place && (
        <>
          {" · "}
          <ExternalLink href={forecastPageUrl(place, language)}>{messages.tour.localForecast}</ExternalLink>
        </>
      )}
    </p>
  );
}

interface Column {
  key: string;
  /** The header icon; its label (with the unit) is what screen readers read. */
  icon: ValueKind | "sky";
  label: string;
}

type Cell = ReactNode;

/**
 * Values per waypoint: one column per criterion, the waypoints as row groups. A waypoint with
 * one row (`rows` of length 1 without a label) puts its name in that row's header; with more
 * rows (morning, afternoon) the name heads the group and each row is labeled.
 */
function PointTable({
  columns,
  groups,
  messages,
}: {
  columns: Column[];
  groups: { point: Point; rows: { label?: string; cells: Cell[] }[] }[];
  messages: Messages;
}) {
  const th = "px-1.5 py-0.5 font-normal";
  const place = (point: Point) => (
    <span className="flex items-start gap-1.5">
      <WaypointIcon kind={point.kind} label={messages.tour.pointKinds[point.kind]} />
      <span>
        {fill(messages.tour.pointPlace, { name: point.name, elevation: elevation(point, messages) }).replace(/, $/, "")}
      </span>
    </span>
  );
  return (
    <table className="w-full border-collapse text-left tabular-nums sm:w-auto">
      <thead>
        <tr className="text-rock-500">
          <td />
          {columns.map((column) => (
            <th key={column.key} scope="col" className={`${th} text-right`}>
              <span className="inline-flex justify-end" title={column.label}>
                {column.icon === "sky" ? (
                  <span className="sr-only">{column.label}</span>
                ) : (
                  <ValueIcon kind={column.icon} label={column.label} />
                )}
              </span>
            </th>
          ))}
        </tr>
      </thead>
      {groups.map(({ point, rows }) => {
        const key = `${point.kind}-${point.name}-${point.elevationM}`;
        const labeled = rows.some((row) => row.label);
        return (
          <tbody key={key} className="border-t border-rock-100">
            {labeled && (
              <tr>
                <th scope="rowgroup" colSpan={columns.length + 1} className={`${th} pt-1 font-medium`}>
                  {place(point)}
                </th>
              </tr>
            )}
            {rows.map((row, index) => (
              <tr key={row.label ?? index}>
                <th scope="row" className={`${th} ${labeled ? "pl-6 text-rock-600" : "font-medium"}`}>
                  {row.label ?? place(point)}
                </th>
                {row.cells.map((cell, cellIndex) => (
                  <td key={columns[cellIndex]?.key} className="px-1.5 py-0.5 text-right">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        );
      })}
    </table>
  );
}

function number(value: number | null, messages: Messages): Cell {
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

export function WeatherDetails({ weather, messages }: { weather: Sourced<TourWeather>; messages: Messages }) {
  const text = messages.tour;
  const columns: Column[] = [
    { key: "sky", icon: "sky", label: text.columns.sky },
    { key: "precipitation", icon: "precipitation", label: text.columns.precipitation },
    { key: "gust", icon: "gust", label: text.columns.gust },
    { key: "chill", icon: "chill", label: text.columns.chill },
  ];
  const halves = [text.halves.morning, text.halves.afternoon];
  const groups = weather.value.points.map((point) => ({
    point,
    rows: point.day.halves.map((values, half) => {
      const pointSky = sky(values.code);
      return {
        label: halves[half],
        cells: [
          <span key="sky" className="inline-flex justify-end" title={text.sky[pointSky]}>
            <SkyIcon sky={pointSky} />
            <span className="sr-only">{text.sky[pointSky]}</span>
          </span>,
          number(values.precipitationMm, messages),
          number(values.gustKmh, messages),
          number(values.windChillC, messages),
        ],
      };
    }),
  }));
  return (
    <div className="space-y-2">
      <Verdict rated={weather.value.weather} messages={messages} />
      <PointTable columns={columns} groups={groups} messages={messages} />
      <Footer weather={weather} messages={messages} />
    </div>
  );
}

/** Snow at each waypoint; the avalanche danger will be one more column. */
export function ConditionsDetails({ weather, messages }: { weather: Sourced<TourWeather>; messages: Messages }) {
  const text = messages.tour;
  const conditions = weather.value.conditions;
  const columns: Column[] = [
    { key: "snowDepth", icon: "snowDepth", label: text.columns.snowDepth },
    { key: "freshSnow", icon: "freshSnow", label: text.columns.freshSnow },
  ];
  const groups = weather.value.points.map((point) => ({
    point,
    rows: [{ cells: [number(point.day.snowDepthCm, messages), number(point.day.freshSnowCm, messages)] }],
  }));
  return (
    <div className="space-y-2">
      {conditions && <Verdict rated={conditions} messages={messages} />}
      <PointTable columns={columns} groups={groups} messages={messages} />
      <Footer weather={weather} messages={messages} />
    </div>
  );
}
