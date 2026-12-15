import type { ConditionsCause } from "@/lib/conditions/rating";
import { formatMeters, formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Rated, RatingReason } from "@/lib/ratings";
import type { Sourced } from "@/lib/sourced";
import { forecastPageUrl } from "@/lib/sources/meteoswiss/forecast-page";
import type { WeatherCause } from "@/lib/weather/rating";
import { freshSnow, halfSummary } from "@/lib/weather/summary";
import type { WeatherPointDay } from "@/lib/weather/day";
import type { TourWeather } from "@/lib/weather/tour";
import { ExternalLink } from "./ExternalLink";
import { RatingIcon, SkyIcon } from "./WeatherIcons";

/**
 * What a tour's weather and conditions ratings rest on, for the tooltip on the rating
 * (from sm up) and the details under the chevron (phones): the reason first, then the
 * values. The rating links to MeteoSwiss's local forecast for the tour's start.
 */

/** The page that explains travel time and ratings. */
export const CALCULATIONS_PATH = "/berechnungen";

type Point = Pick<WeatherPointDay, "kind" | "name" | "elevationM">;

function pointName(point: Point, messages: Messages) {
  const text = messages.tour;
  return fill(text.point, {
    kind: text.pointKinds[point.kind],
    name: point.name,
    elevation: point.elevationM === null ? "" : formatMeters(point.elevationM, messages.intlLocale),
  }).replace(/, $/, "");
}

function reasonText<Cause extends WeatherCause | ConditionsCause>(reason: RatingReason<Cause>, messages: Messages) {
  const value = reason.value === null ? "" : formatNumber(reason.value, messages.intlLocale);
  return fill(messages.tour.at, {
    what: fill(messages.tour.causes[reason.cause], { value }),
    point: pointName(reason.point, messages),
  });
}

function Verdict<Cause extends WeatherCause | ConditionsCause>({
  rated,
  weather,
  messages,
}: {
  rated: Rated<Cause>;
  weather: Sourced<TourWeather>;
  messages: Messages;
}) {
  const word = messages.tour.ratings[rated.rating];
  const place = weather.value.forecastPlace;
  const language = messages.intlLocale.startsWith("de") ? "de" : "en";
  return (
    <div className="flex items-start gap-2">
      <RatingIcon rating={rated.rating} />
      <div>
        <p className="font-semibold">
          {place ? (
            <span title={messages.tour.localForecast}>
              <ExternalLink href={forecastPageUrl(place, language)}>{word}</ExternalLink>
            </span>
          ) : (
            word
          )}
        </p>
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

export function WeatherDetails({ weather, messages }: { weather: Sourced<TourWeather>; messages: Messages }) {
  const text = messages.tour;
  const halves = [
    { label: text.halves.morning, half: 0 as const },
    { label: text.halves.afternoon, half: 1 as const },
  ];
  return (
    <div className="space-y-2">
      <Verdict rated={weather.value.weather} weather={weather} messages={messages} />
      <dl className="space-y-1">
        {halves.map(({ label, half }) => {
          const summary = halfSummary(weather.value.points, half);
          return (
            summary && (
              <div key={label}>
                <dt className="flex items-center gap-1.5 font-medium">
                  <SkyIcon sky={summary.sky} />
                  {label}: {text.sky[summary.sky]}
                </dt>
                <dd className="text-rock-700 tabular-nums">
                  {fill(text.halfValues, {
                    precipitation: formatNumber(summary.precipitation.value, messages.intlLocale),
                    gust: formatNumber(summary.gust.value, messages.intlLocale),
                    chill: formatNumber(summary.chill.value, messages.intlLocale),
                  })}
                </dd>
              </div>
            )
          );
        })}
      </dl>
    </div>
  );
}

export function ConditionsDetails({ weather, messages }: { weather: Sourced<TourWeather>; messages: Messages }) {
  const text = messages.tour;
  const conditions = weather.value.conditions;
  const fresh = freshSnow(weather.value.points);
  return (
    <div className="space-y-2">
      {conditions && <Verdict rated={conditions} weather={weather} messages={messages} />}
      <div>
        <p className="font-medium">{text.snowDepth}</p>
        <ul className="tabular-nums">
          {weather.value.points.map((point) => (
            <li key={`${point.kind}-${point.name}-${point.elevationM}`}>
              {pointName(point, messages)}:{" "}
              {point.day.snowDepthCm === null
                ? messages.common.unknown
                : `${formatNumber(point.day.snowDepthCm, messages.intlLocale)} cm`}
            </li>
          ))}
        </ul>
        {fresh !== null && (
          <p className="mt-1">{fill(text.freshSnow, { value: formatNumber(fresh, messages.intlLocale) })}</p>
        )}
      </div>
    </div>
  );
}
