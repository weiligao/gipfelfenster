"use client";

import type { ReactNode } from "react";
import { barrierFreeLevel, convertedFrom, fitnessLevel, gradeIn } from "@/lib/grades";
import { ACTIVITY_PROFILES, type ActivityProfile } from "@/lib/activities";
import { formatHoursMinutes, formatMeters, formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { TourWildlife } from "@/lib/notices/wildlife";
import type { Sourced } from "@/lib/sourced";
import { hasDistance, hasGrades, hasSkiStyles } from "@/lib/tour-search";
import { FERRATA_GRADE_SOURCE } from "@/lib/tours/sources";
import type { StatedTimes } from "@/lib/tours/imported";
import type { SurfaceKm } from "@/lib/tours/surface";
import type { HutLink } from "@/lib/weather/tour";
import type { TourActivity } from "@/lib/tours/tour";
import type { TourSummary, TripHalf, Variant, Waypoint } from "@/lib/tours/summary";
import { SBB_BIKES_URL } from "@/lib/travel/sbb-link";
import type { TravelStop } from "@/lib/travel/stop";
import { climbNoteText, ClimbValue } from "./ClimbValue";
import { Closures } from "./Closures";
import { ExternalLink } from "./ExternalLink";
import { Firing } from "./Firing";
import { SunTimes, UnknownEndLine, WaypointWays } from "./Journeys";
import { MissingValue } from "./MissingValue";
import { RatingWithNote } from "./RatingNote";
import { RecentReports } from "./RecentReports";
import { noConditionsReason, noTravelReason } from "./tour-texts";
import { Surface } from "./Surface";
import { TourSources } from "./TourTitle";
import { WaypointTable } from "./WeatherDetails";
import { Wildlife } from "./Wildlife";

function meters(value: Sourced<number> | null, messages: Messages) {
  return value ? formatMeters(value.value, messages.intlLocale) : null;
}

/** «Kronberg, 1'662 m» */
function targetText({ target }: Pick<TourSummary, "target">, messages: Messages): string | null {
  if (!target) {
    return null;
  }
  const { name, elevationM } = target.value;
  // The elevation stays on one line.
  return elevationM === null
    ? name
    : `${name}, ${formatMeters(elevationM, messages.intlLocale).replaceAll(" ", "\u00a0")}`;
}

/** Why a tour has no target, with its highest point instead. */
function noTargetReason({ highestPointM }: Pick<TourSummary, "highestPointM">, messages: Messages): string {
  const elevation = meters(highestPointM, messages);
  return elevation ? fill(messages.tour.noTargetHighest, { elevation }) : messages.tour.noTarget;
}

/** The travel time and the ratings of a tour or a variant, or why there are none. */
export function dayValues(
  tour: Pick<Variant, "activity" | "travel" | "remoteEnds" | "unknownEnd" | "weather">,
  withWeather: boolean,
  messages: Messages,
) {
  const text = messages.tour;
  const noTravel = noTravelReason(tour, messages);
  const travelTime = tour.travel ? formatHoursMinutes(tour.travel.minutes) : null;
  const weather = tour.weather;
  // Why a rating is missing: no forecast for the day, none at the tour's points, or no value the conditions rate.
  let missing = text.noForecastDay;
  if (withWeather) {
    missing = text.noForecastTour;
  }
  const conditions = weather?.value.conditions ?? null;
  const snowCm = weather?.value.snowCm ?? null;
  let conditionsMissing = missing;
  if (weather) {
    const reason = noConditionsReason(tour.activity, messages);
    conditionsMissing = snowCm === null ? reason : `${text.snowShown} ${reason}`;
  }
  const ratings = [
    {
      key: "weather",
      label: text.weather,
      rated: weather?.value.weather ?? null,
      shown: null,
      missing,
    },
    {
      key: "conditions",
      label: text.conditions,
      rated: conditions,
      // What stands instead of a rating; `missing` is its note.
      shown: snowCm === null ? null : fill(text.causes.snow, { value: snowCm }),
      missing: conditionsMissing,
    },
  ];
  return { travelTime, noTravel, ratings };
}

/** Who gives the grade if not the tour's source, or what its source gives if the grade is converted. */
export function gradeNote({ value, source }: NonNullable<TourSummary["grade"]>, messages: Messages): string | null {
  const text = messages.tour;
  if (source.name === FERRATA_GRADE_SOURCE.name) {
    return fill(text.gradeFrom, { source: source.name, grade: value.original });
  }
  const wheelchair = barrierFreeLevel(value.original);
  if (wheelchair) {
    return fill(text.gradeBarrierFree, { source: source.name, grade: text.levels[wheelchair] });
  }
  if (fitnessLevel(value.label)) {
    return fill(text.gradeFitness, { source: source.name });
  }
  const from = convertedFrom(value);
  return (
    from &&
    fill(text.gradeConverted, { source: source.name, grade: "word" in from ? text.levels[from.word] : from.step })
  );
}

/** Whether a tour type has a value at all: some have no grades, others no lengths. Then its column and its filter are left out. */
export const hasValue = (activity: TourActivity, key: string) =>
  (key !== "grade" || hasGrades(activity)) && (key !== "distance" || hasDistance(activity));

/** What a tour's row and its page both show. */
export function tourValues(tour: TourSummary, withWeather: boolean, messages: Messages) {
  const text = messages.tour;
  const noSourceValue = fill(text.noSourceValue, { source: tour.site });
  // Columns in the list, on phones below the title, those the tour type has; `missing` says why there is no value.
  const values: { key: string; label: string; value: string | null; missing: string; note?: string | null }[] = [
    { key: "target", label: text.target, value: targetText(tour, messages), missing: noTargetReason(tour, messages) },
    {
      key: "grade",
      label: text.grade,
      value: tour.grade && gradeIn(messages, tour.grade.value.label),
      missing: noSourceValue,
      note: tour.grade && gradeNote(tour.grade, messages),
    },
    {
      key: "distance",
      label: text.distance,
      value: tour.distanceKm && `${formatNumber(tour.distanceKm.value, messages.intlLocale)} km`,
      missing: noSourceValue,
    },
    {
      key: "ascent",
      label: text.ascent,
      value: meters(tour.ascentM, messages),
      missing: noSourceValue,
      note: climbNoteText(tour, "ascent", messages),
    },
    {
      key: "descent",
      label: text.descent,
      value: meters(tour.descentM, messages),
      missing: noSourceValue,
      note: climbNoteText(tour, "descent", messages),
    },
  ];
  return {
    values: values.filter(({ key }) => hasValue(tour.activity, key)),
    ...dayValues(tour, withWeather, messages),
  };
}

/** The walking time the tour's source states; nothing if it doesn't state one. */
export function routeValues({ walkingMin, walkingBackMin }: StatedTimes, messages: Messages) {
  const text = messages.tour;
  if (!walkingMin) {
    return [];
  }
  const time = formatHoursMinutes(walkingMin);
  const eachWay = walkingMin === walkingBackMin ? text.eachWay : text.bothWays;
  const value = walkingBackMin ? fill(eachWay, { time, back: formatHoursMinutes(walkingBackMin) }) : time;
  return [{ key: "walkingTime", label: text.walkingTime, value, missing: "" }];
}

/** The styles a cross-country trail is groomed for; nothing for the other tours. */
function skiStyleValues(
  { activity, skiStyles, site }: Pick<TourSummary, "activity" | "skiStyles" | "site">,
  messages: Messages,
) {
  const text = messages.tour;
  if (!hasSkiStyles(activity)) {
    return [];
  }
  const value = skiStyles?.value.map((style) => text.skiStyles[style]).join(", ") ?? null;
  return [{ key: "skiStyle", label: text.skiStyle, value, missing: fill(text.noSourceValue, { source: site }) }];
}

/** «810 m (3:30 h)»: the way up or down with the time the source states for it, if any; the time alone without meters. */
export function withTime(meters: string | null, minutes: number | null): string | null {
  if (minutes === null) {
    return meters;
  }
  const time = formatHoursMinutes(minutes);
  return meters === null ? time : `${meters} (${time})`;
}

/** A part of the page, with its heading. */
function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 font-semibold text-rock-700">{heading}</h2>
      {children}
    </section>
  );
}

/** On a tour's page: its values for the day, and how to get there. */
export function TourDetails({
  tour,
  stated,
  surface,
  wildlife,
  localSite,
  withTravel,
  withWeather,
  origin,
  date,
  trip,
  waypoints,
  otherTours,
  messages,
}: {
  tour: TourSummary;
  /** What its source says of times. */
  stated: Sourced<StatedTimes>;
  /** Null when it isn't known. */
  surface: Sourced<SurfaceKm> | null;
  /** The wildlife zones on it; null for a tour that isn't on snow. */
  wildlife: Sourced<TourWildlife> | null;
  /** The website of a cross-country trail's center, club or region, if known. */
  localSite: Sourced<HutLink> | null;
  withTravel: boolean;
  withWeather: boolean;
  /** Where the travel times start, and the day searched (YYYY-MM-DD), for the SBB links. */
  origin: TravelStop;
  date: string;
  /** The ways there and back. */
  trip: Record<"out" | "back", TripHalf>;
  waypoints: readonly Waypoint[];
  /** Its variants, and its previous and next stages. */
  otherTours?: ReactNode;
  messages: Messages;
}) {
  const text = messages.tour;
  const { values, travelTime, noTravel, ratings } = tourValues(tour, withWeather, messages);
  const { weather } = tour;
  const profile: ActivityProfile = ACTIVITY_PROFILES[tour.activity];
  const hasUnknownEnd = withTravel && tour.unknownEnd !== null;
  const statedMin: Record<string, number | null> = {
    ascent: stated.value.ascentMin,
    descent: stated.value.descentMin,
  };
  return (
    <div className="space-y-6 text-sm">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        {[
          ...values.map(({ note, ...shown }) => {
            const value = withTime(shown.value, statedMin[shown.key] ?? null);
            return {
              ...shown,
              value: value && (
                <ClimbValue
                  id={`note-${shown.key}`}
                  label={shown.label}
                  value={value}
                  note={note ?? null}
                  align="start"
                  messages={messages}
                />
              ),
            };
          }),
          ...routeValues(stated.value, messages),
          ...skiStyleValues(tour, messages),
          {
            key: "travel",
            label: text.travel,
            value: travelTime,
            missing: withTravel ? noTravel : messages.tourPage.noTravel,
          },
          ...ratings.map(({ key, label, rated, shown, missing }) => ({
            key,
            label,
            value:
              (rated ?? shown) === null ? null : (
                <RatingWithNote
                  id={`rating-${key}`}
                  label={label}
                  rated={rated}
                  shown={shown}
                  missing={missing}
                  messages={messages}
                />
              ),
            missing,
          })),
        ].map(({ key, label, value, missing }) => (
          <div key={key} className={key === "target" ? "max-sm:col-span-2" : ""}>
            <dt className="font-medium text-rock-500">{label}</dt>
            <dd className={`text-rock-800 tabular-nums ${value === null ? "[&>button]:-ml-1" : ""}`}>
              {value ?? (
                <MissingValue id={`missing-${key}`} label={label} reason={missing} align="start" messages={messages} />
              )}
            </dd>
          </div>
        ))}
      </dl>
      {withTravel && profile.withBike && (
        <p className="text-rock-600">
          {text.bike.about}{" "}
          <ExternalLink href={SBB_BIKES_URL[messages.locale]} messages={messages}>
            {text.onSbb}
          </ExternalLink>
        </p>
      )}
      {surface && (
        <Section heading={messages.surface.heading}>
          <Surface surface={surface} messages={messages} />
        </Section>
      )}
      {tour.closures && (
        <Section heading={messages.closures.heading}>
          <Closures closures={tour.closures} hasLine={tour.hasLine} messages={messages} />
        </Section>
      )}
      {tour.firing && tour.firing.value.ranges.length > 0 && (
        <Section heading={messages.firing.heading}>
          <Firing firing={tour.firing} hasLine={tour.hasLine} messages={messages} />
        </Section>
      )}
      {wildlife && wildlife.value.zones.length + wildlife.value.outOfSeason.length > 0 && (
        <Section heading={messages.wildlife.heading}>
          <Wildlife wildlife={wildlife} hasLine={tour.hasLine} messages={messages} />
        </Section>
      )}
      {tour.approachUrl && (
        <Section heading={text.sections.approach}>
          <ExternalLink href={tour.approachUrl} hint={text.sections.approach} messages={messages}>
            {text.approach}
          </ExternalLink>
        </Section>
      )}
      <Section heading={text.sections.sources}>
        <TourSources tour={tour} messages={messages} />
        {localSite && (
          <p className="mt-1 text-rock-800">
            <ExternalLink href={localSite.value.url} messages={messages}>
              {new URL(localSite.value.url).hostname.replace(/^www\./, "")}
            </ExternalLink>
          </p>
        )}
      </Section>
      <Section heading={text.sections.reports}>
        <RecentReports
          // Another tour's starts with its last ones again.
          key={tour.id}
          tourId={tour.id}
          reports={tour.reports?.value ?? []}
          hasMore={tour.moreReports}
          messages={messages}
        />
      </Section>
      {otherTours && <div className="space-y-6">{otherTours}</div>}
      {/* The table takes the most space, so it comes last. */}
      {(waypoints.length > 0 || hasUnknownEnd) && (
        <Section heading={text.sections.waypoints}>
          {waypoints.length > 0 && (
            <WaypointTable
              waypoints={waypoints}
              weather={weather}
              profile={ACTIVITY_PROFILES[tour.activity]}
              ways={(place, view) => (
                <>
                  <WaypointWays place={place} view={view} trip={trip} origin={origin} date={date} messages={messages} />
                  <SunTimes placeId={place.id} trip={trip} messages={messages} />
                </>
              )}
              messages={messages}
            />
          )}
          {hasUnknownEnd && <UnknownEndLine tour={tour} messages={messages} />}
        </Section>
      )}
    </div>
  );
}
