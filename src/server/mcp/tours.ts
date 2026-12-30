import "server-only";
import { ACTIVITY_PROFILES, isOnSnow } from "@/lib/activities";
import { APP_URL } from "@/lib/app-url";
import { wetness, type ConditionsCause } from "@/lib/conditions/rating";
import { gradeIn } from "@/lib/grades";
import { fill, getMessages, type Locale } from "@/lib/i18n";
import { apiPath, localePath } from "@/lib/i18n/locale";
import { sourcePage } from "@/lib/i18n/source-page";
import { inLanguage } from "@/lib/notices/translated";
import type { Rated } from "@/lib/ratings";
import { forecastPageUrl } from "@/lib/sources/meteoswiss/forecast-page";
import { bulletinPdfUrl } from "@/lib/sources/slf/bulletin-link";
import { TOUR_SOURCES, TRAVEL_SOURCE } from "@/lib/tours/sources";
import type { OtherRoute, TourSummary, TourWithRoutes, TripHalf, Variant } from "@/lib/tours/summary";
import { UNKNOWN_LANGUAGE } from "@/lib/tours/titles";
import type { TourActivity } from "@/lib/tours/tour";
import { ACTIVITY_SLUG, tourPagePath, type TourSearch } from "@/lib/tour-search";
import type { Journey } from "@/lib/travel/profile";
import { sbbLink } from "@/lib/travel/sbb-link";
import { clockTime, type TravelStop } from "@/lib/travel/stop";
import type { PointDay } from "@/lib/weather/day";
import type { WeatherCause } from "@/lib/weather/rating";
import { sky } from "@/lib/weather/summary";
import type { TourPoint, TourWeather } from "@/lib/weather/tour";
import type { Credits } from "./credits";

/**
 * Tours as the MCP tools answer with them: the values the pages show, in English, without what only a page needs.
 * Titles, grade letters and linked pages are in the language asked for (`AnswerDay`).
 * Null is a value the source doesn't have; a field the tour's type doesn't rate is left out.
 */

const text = getMessages("en").tour;
/** In a waypoint's row the page's "Start" also stands for a traverse's end; an assistant would take it at its word. */
const KINDS = { ...text.pointKinds, "access-point": "Start or end" };

/** What an answer's tours are shown for. */
export interface AnswerDay {
  /** YYYY-MM-DD. */
  date: string;
  origin: TravelStop;
  /** The search's station; null for the default. */
  from: TourSearch["from"];
  /** Of titles, grades and pages: German unless the assistant asks for another. */
  locale: Locale;
  /** Of the pages and texts that German isn't the default for. */
  linkLocale: Locale;
  /** When the travel times were computed; null without any for the day. */
  travelAsOf: string | null;
}

const pageUrl = (id: number, { date, from, locale }: AnswerDay) =>
  `${APP_URL}${localePath(locale, tourPagePath(id, { date, from }))}`;

/** Undefined where its source doesn't say it. */
const titleLanguage = (lang: string) => (lang === UNKNOWN_LANGUAGE ? undefined : lang);

/** Its title counts as a value: with it, a tour that has no other is credited too. */
function creditTitle(
  field: string,
  { source, readAt }: Pick<TourSummary, "source" | "readAt">,
  url: string,
  credits: Credits,
) {
  const { name, license } = TOUR_SOURCES[source];
  credits.add(field, { source: { name, url }, license, asOf: readAt, method: "stated" });
  return name;
}

function creditTravel({ travelAsOf }: AnswerDay, credits: Credits) {
  if (travelAsOf !== null) {
    credits.add("travel", {
      source: TRAVEL_SOURCE,
      license: TRAVEL_SOURCE.license,
      asOf: travelAsOf,
      method: "calculated",
    });
  }
}

/** The rating with its reasons, e.g. "Gusts 55 km/h (Summit Pazolastock, afternoon)". */
function rating({ rating, reasons }: Rated<WeatherCause | ConditionsCause>) {
  return {
    rating,
    reasons: reasons.map(({ cause, value, point, half }) => {
      const what = fill(text.causes[cause], value === null ? {} : { value });
      const place = [
        `${KINDS[point.kind]} ${point.name}`.trim(),
        half === null ? null : ["morning", "afternoon"][half],
      ];
      return fill(text.at, { what, point: place.filter(Boolean).join(", ") });
    }),
  };
}

function ratings(sourced: TourSummary["weather"] | Variant["weather"], credits: Credits) {
  const value = credits.take("weather", sourced);
  if (sourced && value?.conditions) {
    credits.add("conditions", sourced);
  }
  return {
    weather: value && rating(value.weather),
    conditions: value?.conditions
      ? { ...rating(value.conditions), not_rated: value.conditions.unrated.map((cause) => text.unrated[cause]) }
      : null,
  };
}

/** The avalanche danger counts in the conditions, and the bulletin is another source than the forecast. */
function creditBulletin(weather: TourSummary["weather"], credits: Credits) {
  const bulletin = weather?.value.avalanche;
  if (bulletin) {
    credits.add("conditions", { ...bulletin, method: "calculated" });
  }
}

/** The day's closures on it, in the source's words; left out for the tours none are looked for. */
function closures(tour: TourSummary, { linkLocale }: AnswerDay, credits: Credits) {
  return credits.take("closures", tour.closures)?.map(({ texts, hasDetour, mapUrl }) => {
    const { title, reason, dates, text, url } = inLanguage(texts, linkLocale);
    return { title, reason, dates, has_detour: hasDetour, details: text ?? undefined, url: url ?? mapUrl };
  });
}

/** The day's firing in the danger zones it leads through; left out for a tour through none. */
function firing(tour: TourSummary, { linkLocale }: AnswerDay, credits: Credits) {
  if (!tour.firing || tour.firing.value.ranges.length === 0) {
    return undefined;
  }
  const { ranges, isPublished, firing } = credits.take("firing", tour.firing) ?? tour.firing.value;
  return {
    ranges: ranges.map(({ name, page }) => ({ name, url: page[linkLocale] })),
    notices_published: isPublished,
    on_this_day: firing.map(({ range, zone, times, notice }) => ({
      range,
      zone,
      times,
      notice_url: notice?.[linkLocale],
    })),
  };
}

/** Where its ascent is counted from, if not from its start: the ascent from there is higher. Left out where it fits. */
function climbFrom(note: TourSummary["climbNote"], field: string, credits: Credits) {
  const value = credits.take(field, note);
  return (
    (value && {
      name: value.name,
      elevation_m: value.elevationM,
      with_lift: value.withLift,
      not_from: { name: value.start.name, elevation_m: value.start.elevationM },
      descent_too: value.withDescent,
    }) ??
    undefined
  );
}

/** What a list or a tour's own answer has of it. */
export function tourAnswer(tour: TourSummary, day: AnswerDay, credits: Credits) {
  const { travel, unknownEnd } = tour;
  if (travel) {
    creditTravel(day, credits);
  }
  creditBulletin(tour.weather, credits);
  const target = credits.take("target", tour.target);
  const grade = credits.take("grade", tour.grade);
  const sourceUrl = sourcePage(tour.url, day.locale);
  return {
    id: tour.id,
    title: tour.title,
    title_language: titleLanguage(tour.lang),
    page_url: pageUrl(tour.id, day),
    source: creditTitle("title", tour, sourceUrl, credits),
    source_url: sourceUrl,
    as_of: tour.readAt,
    grade: grade && gradeIn(day.locale, grade.label),
    ascent_m: credits.take("ascent_m", tour.ascentM),
    descent_m: credits.take("descent_m", tour.descentM),
    ascent_counted_from: climbFrom(tour.climbNote, "ascent_counted_from", credits),
    target: target && { name: target.name, elevation_m: target.elevationM },
    // As on the pages, only where there is no target.
    highest_point_m: target ? undefined : credits.take("highest_point_m", tour.highestPointM),
    travel: travel && {
      minutes_there_and_back: travel.minutes,
      start_stop: travel.startStop.name,
      end_stop: travel.endStop.name,
    },
    ends_without_stop: tour.remoteEnds.length > 0 ? tour.remoteEnds.map(({ name }) => name) : undefined,
    unknown_end: unknownEnd ?? undefined,
    ...ratings(tour.weather, credits),
    closures: closures(tour, day, credits),
    firing: firing(tour, day, credits),
  };
}

function journey(
  from: TravelStop,
  to: TravelStop,
  { date, linkLocale }: AnswerDay,
  { departure, arrival, via }: Journey,
) {
  return {
    from: from.name,
    to: to.name,
    departure: clockTime(departure),
    arrival: clockTime(arrival),
    minutes: arrival - departure,
    // Joined at a hub: the timetable may know a better way.
    calculated_with_change_at: via?.name,
    timetable_url: sbbLink(from, to, date, departure, linkLocale),
  };
}

/** The shortest journeys there and back; where there is only one of them, that one. */
function journeys(tour: TourWithRoutes, halves: Record<"out" | "back", TripHalf>, day: AnswerDay, credits: Credits) {
  const { travel } = tour;
  const out = travel ? { stop: travel.startStop, leg: travel.out } : halves.out.travel;
  const back = travel ? { stop: travel.endStop, leg: travel.back } : halves.back.travel;
  if (out || back) {
    creditTravel(day, credits);
  }
  return {
    there: out && journey(day.origin, out.stop, day, out.leg),
    back: back && journey(back.stop, day.origin, day, back.leg),
  };
}

const HALVES = ["morning", "afternoon"] as const;

/** A waypoint's values for the day: those the tour type rates, as in the page's table. */
function waypoint(
  { kind, name, elevationM, forecastPage, day, danger, stations, link }: TourPoint,
  activity: TourActivity,
  linkLocale: Locale,
) {
  const profile = ACTIVITY_PROFILES[activity];
  const half = (index: 0 | 1) => {
    const values = day.halves[index];
    return {
      sky: text.sky[sky(values.code)],
      precipitation_mm_per_hour: values.rainMmH,
      gusts_km_h: values.gustKmh,
      wind_chill_c: values.windChillC,
      warmest_hour_c: values.maxTempC,
      lightning_potential_j_kg: profile.weatherLimits.thunderstorm ? values.maxLpi : undefined,
    };
  };
  return {
    name,
    kind: KINDS[kind],
    elevation_m: elevationM,
    website_url: link?.value.url,
    [HALVES[0]]: half(0),
    [HALVES[1]]: half(1),
    ...ground(day, activity),
    avalanche_danger: danger ? { level: danger.level, subdivision: danger.subdivision } : undefined,
    avalanche_bulletin_url: danger ? bulletinPdfUrl(danger.regionId, linkLocale) : undefined,
    forecast_url: forecastPage ? forecastPageUrl(forecastPage.place, linkLocale) : undefined,
    measured_snow:
      stations.length > 0
        ? stations.map(({ value, source }) => ({
            station: value.name,
            elevation_m: value.elevationM,
            depth_cm: value.depthCm,
            measured_at: value.measuredAt,
            source: source.name,
            source_url: source.url,
          }))
        : undefined,
  };
}

function ground(day: PointDay, activity: TourActivity) {
  const { snow, wetGround, coldSpell } = ACTIVITY_PROFILES[activity];
  return {
    snow_depth_cm: snow ? day.snowDepthCm : undefined,
    fresh_snow_24h_cm: isOnSnow(ACTIVITY_PROFILES[activity]) ? day.freshSnowCm : undefined,
    wet_ground_mm: wetGround ? (wetness(day)?.value ?? null) : undefined,
    ice_days_in_a_row: coldSpell ? (day.iceDays?.count ?? null) : undefined,
  };
}

function waypoints(
  weather: TourSummary["weather"],
  activity: TourActivity,
  { linkLocale }: AnswerDay,
  credits: Credits,
) {
  if (!weather) {
    return null;
  }
  const { points, avalanche }: TourWeather = weather.value;
  credits.add("waypoints", weather);
  if (avalanche) {
    credits.add("waypoints.avalanche_danger", avalanche);
  }
  for (const station of points.flatMap(({ stations }) => stations)) {
    credits.add("waypoints.measured_snow", station);
  }
  for (const { link } of points) {
    if (link) {
      credits.add("waypoints.website_url", link);
    }
  }
  return points.map((point) => waypoint(point, activity, linkLocale));
}

/** Camptocamp's reports are CC BY-NC-ND: linked, never passed on. */
function reports({ reports, moreReports }: TourWithRoutes, credits: Credits) {
  if (reports && reports.value.length > 0) {
    credits.add("report_urls", reports);
  }
  return {
    report_urls: reports?.value.map(({ url }) => url) ?? [],
    more_reports_url: moreReports ? reports?.source.url : undefined,
  };
}

/** Up to 39 climbs share a crag: the page has all of them. */
const MAX_VARIANTS = 10;

function variant(route: OtherRoute & Pick<Variant, "travel" | "weather">, day: AnswerDay, credits: Credits) {
  const page = pageUrl(route.id, day);
  const { weather, conditions } = ratings(route.weather, credits);
  const grade = credits.take("variants", route.grade);
  if (route.travel) {
    creditTravel(day, credits);
  }
  return {
    id: route.id,
    title: route.title,
    title_language: titleLanguage(route.lang),
    page_url: page,
    source: creditTitle("variants", route, page, credits),
    grade: grade && gradeIn(day.locale, grade),
    ascent_m: credits.take("variants", route.ascentM),
    descent_m: credits.take("variants", route.descentM),
    ascent_counted_from: climbFrom(route.climbNote, "variants", credits),
    travel_minutes: route.travel?.minutes ?? null,
    weather: weather?.rating ?? null,
    conditions: conditions?.rating ?? null,
  };
}

export function tourDetails(
  tour: TourWithRoutes,
  halves: Record<"out" | "back", TripHalf>,
  day: AnswerDay,
  credits: Credits,
) {
  return {
    ...tourAnswer(tour, day, credits),
    activity: ACTIVITY_SLUG[tour.activity],
    journeys: journeys(tour, halves, day, credits),
    waypoints: waypoints(tour.weather, tour.activity, day, credits),
    same_tour_elsewhere: tour.similar.map(({ site, url, title, lang }) => ({
      site,
      url: sourcePage(url, day.locale),
      title,
      title_language: titleLanguage(lang),
    })),
    approach_url: tour.approachUrl ?? undefined,
    gpx_url: tour.hasLine ? `${APP_URL}${apiPath(day.locale, `/api/tours/${tour.id}/gpx`)}` : null,
    ...reports(tour, credits),
    variants_total: tour.moreRoutes.length,
    variants: tour.moreRoutes.slice(0, MAX_VARIANTS).map((route) => variant(route, day, credits)),
  };
}
