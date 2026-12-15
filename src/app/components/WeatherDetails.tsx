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
import { MissingIcon, RatingIcon, SkyIcon, ValueIcon, WaypointIcon, type ValueKind } from "./WeatherIcons";

/**
 * What a tour's weather and conditions ratings rest on, in the tour's details: a line per
 * rating with its reasons, and one table of the values at each waypoint (weather for the
 * morning and the afternoon, snow for the day) with when the forecast was made and a link to
 * MeteoSwiss's local forecast for the tour's start.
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
/** The first snow column: a line marks where the weather ends. */
const snowStart = "border-l border-rock-200";

/**
 * The values at each waypoint: a row per waypoint with its name and the snow of the day, then
 * a row each for the morning and the afternoon with the weather. The avalanche danger will be
 * one more column.
 */
export function WaypointTable({ weather, messages }: { weather: Sourced<TourWeather>; messages: Messages }) {
  const text = messages.tour;
  const columns: { key: string; icon: ValueKind | "sky"; label: string }[] = [
    { key: "sky", icon: "sky", label: text.columns.sky },
    { key: "precipitation", icon: "precipitation", label: text.columns.precipitation },
    { key: "gust", icon: "gust", label: text.columns.gust },
    { key: "chill", icon: "chill", label: text.columns.chill },
    { key: "snowDepth", icon: "snowDepth", label: text.columns.snowDepth },
    { key: "freshSnow", icon: "freshSnow", label: text.columns.freshSnow },
  ];
  const halves = [
    { long: text.halves.morning, short: text.halvesShort.morning },
    { long: text.halves.afternoon, short: text.halvesShort.afternoon },
  ];
  const language = messages.intlLocale.startsWith("de") ? "de" : "en";
  return (
    <div className="space-y-1.5">
      <table className="w-full border-collapse text-left tabular-nums sm:w-auto">
        <thead>
          <tr className="text-rock-500">
            <td />
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                title={column.label}
                className={`${cell} font-normal ${column.key === "snowDepth" ? snowStart : ""}`}
              >
                {column.icon === "sky" ? (
                  <span className="sr-only">{column.label}</span>
                ) : (
                  <span className="inline-flex justify-center">
                    <ValueIcon kind={column.icon} label={column.label} />
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        {weather.value.points.map((point) => {
          const page = point.forecastPage;
          return (
            <tbody key={`${point.kind}-${point.name}-${point.elevationM}`} className="border-t border-rock-200">
              <tr>
                <th scope="rowgroup" colSpan={5} className="py-1 pr-2 align-middle font-medium">
                  <span className="flex items-center gap-1.5">
                    <WaypointIcon kind={point.kind} label={text.pointKinds[point.kind]} />
                    <span>
                      {page?.locality === null ? (
                        <ExternalLink href={forecastPageUrl(page.place, language)} messages={messages}>
                          {point.name}
                        </ExternalLink>
                      ) : (
                        point.name
                      )}
                      {point.elevationM !== null && (
                        <>
                          , <span className="whitespace-nowrap">{elevation(point, messages)}</span>
                        </>
                      )}
                      {page?.locality && (
                        <>
                          {" · "}
                          <ExternalLink
                            href={forecastPageUrl(page.place, language)}
                            messages={messages}
                            className="font-normal text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
                          >
                            {fill(text.localForecast, { place: page.locality })}
                          </ExternalLink>
                        </>
                      )}
                    </span>
                  </span>
                </th>
                <td className={`${cell} ${snowStart}`}>{number(point.day.snowDepthCm, messages)}</td>
                <td className={cell}>{number(point.day.freshSnowCm, messages)}</td>
              </tr>
              {point.day.halves.map((values, half) => {
                const pointSky = sky(values.code);
                const label = halves[half];
                return (
                  <tr key={label?.long} className="text-rock-700">
                    <th scope="row" className="py-1 pr-2 pl-6 align-middle font-normal whitespace-nowrap">
                      <span className="sm:hidden" aria-hidden="true">
                        {label?.short}
                      </span>
                      <span className="max-sm:sr-only">{label?.long}</span>
                    </th>
                    <td className={cell} title={text.sky[pointSky]}>
                      <span className="inline-flex justify-center">
                        <SkyIcon sky={pointSky} />
                      </span>
                      <span className="sr-only">{text.sky[pointSky]}</span>
                    </td>
                    <td className={cell}>{number(values.precipitationMm, messages)}</td>
                    <td className={cell}>{number(values.gustKmh, messages)}</td>
                    <td className={cell}>{number(values.windChillC, messages)}</td>
                    <td className={`${cell} ${snowStart}`} />
                    <td className={cell} />
                  </tr>
                );
              })}
            </tbody>
          );
        })}
      </table>
      <p className="text-rock-500">
        {fill(text.forecastSource, { time: formatAsOf(weather.asOf, messages.intlLocale) })}
      </p>
    </div>
  );
}
