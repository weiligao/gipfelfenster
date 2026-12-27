"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { formatHoursMinutes, formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { Sourced } from "@/lib/sourced";
import type { TourSearch } from "@/lib/tour-search";
import type { TourMarker, TourWithRoutes } from "@/lib/tours/summary";
import { RouteTypeIcon } from "../RouteTypeIcon";
import { MoreRoutes, RouteNumber } from "../TourLinks";
import { TourPageLink } from "../TourPageLink";
import { moreRoutesHeading, noTravelReason } from "../tour-texts";
import { TourSources } from "../TourTitle";
import { RatingValue } from "../WeatherDetails";
import { MissingIcon, RatingIcon } from "../WeatherIcons";
import type { RouteMark } from "./colors";
import { worse } from "./worse";

/** The panel over the map; opening it moves the focus there, and Escape closes it. */
function Panel({
  heading,
  onClose,
  messages,
  children,
}: {
  heading: ReactNode;
  onClose: () => void;
  messages: Messages;
  children: ReactNode;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => panel.current?.focus(), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-label={messages.map.card}
      className="absolute inset-x-2 bottom-2 z-10 max-h-[65%] overflow-y-auto rounded-lg border border-rock-200 bg-surface p-4 text-sm text-rock-800 shadow-lg sm:right-auto sm:bottom-3 sm:left-3 sm:max-h-[80%] sm:w-80"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 font-medium">{heading}</h2>
        <button
          type="button"
          aria-label={messages.common.close}
          onClick={onClose}
          className="-mt-1 -mr-1 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-rock-600 hover:bg-rock-100"
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" stroke="currentColor" strokeWidth="1.75">
            <path d="m3 3 10 10M13 3 3 13" />
          </svg>
        </button>
      </div>
      {children}
    </section>
  );
}

/** The tours at one place, which no zooming in would part: a list to choose from. */
export function PlaceCard({
  markers,
  onChoose,
  onClose,
  messages,
}: {
  markers: readonly TourMarker[];
  onChoose: (id: number) => void;
  onClose: () => void;
  messages: Messages;
}) {
  return (
    <Panel heading={fill(messages.map.samePlace, { count: markers.length })} onClose={onClose} messages={messages}>
      <ul className="mt-2 space-y-1">
        {markers.map((marker) => {
          const rating = worse(marker);
          return (
            <li key={marker.id}>
              <button
                type="button"
                onClick={() => onChoose(marker.id)}
                className="flex min-h-8 w-full cursor-pointer items-center gap-2 rounded text-left text-glacier-600 hover:underline"
              >
                {rating ? (
                  <RatingIcon rating={rating} label={messages.tour.ratings[rating]} />
                ) : (
                  <MissingIcon label={messages.map.unrated} />
                )}
                <span>{marker.title}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function LinkList({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <div className="mt-3 text-xs">
      <h3 className="mb-1 font-medium text-rock-500">{heading}</h3>
      {children}
    </div>
  );
}

/** The tour chosen on the map, with the values its row in the list has. */
export function TourCard({
  title,
  tour,
  failed,
  search,
  routeNote,
  withTravel,
  withWeather,
  marks,
  onVariant,
  onClose,
  messages,
}: {
  title: string;
  /** Null while its values load, or when they can't be loaded (`failed`). */
  tour: TourWithRoutes | null;
  failed: boolean;
  search: TourSearch;
  /** What to know about the route drawn, e.g. that the source has none. */
  routeNote: string | null;
  withTravel: boolean;
  withWeather: boolean;
  /** Of the routes on the map, by tour. */
  marks: ReadonlyMap<number, RouteMark>;
  onVariant: (id: number) => void;
  onClose: () => void;
  messages: Messages;
}) {
  const text = messages.tour;
  const meters = (value: Sourced<number> | null) => (value ? formatMeters(value.value, messages.intlLocale) : null);
  const mark = tour && tour.moreRoutes.length > 0 ? marks.get(tour.id) : undefined;
  const heading = tour ? (
    <span className="flex items-start gap-2">
      {mark && (
        <span className="-mt-1 shrink-0">
          <RouteNumber mark={mark} isChosen />
        </span>
      )}
      <TourPageLink id={tour.id} search={search} className="min-w-0 hover:underline">
        {tour.title}
      </TourPageLink>
    </span>
  ) : (
    title
  );
  const missing = withWeather ? text.noForecastTour : text.noForecastDay;
  return (
    <Panel heading={heading} onClose={onClose} messages={messages}>
      {failed && (
        <p role="alert" className="mt-2">
          {messages.map.tourError}
        </p>
      )}
      {!tour && !failed && <p className="mt-2 text-rock-600">{messages.results.loading}</p>}
      {tour && <TourSources tour={tour} messages={messages} />}
      {tour && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
          <div>
            <dt className="font-medium text-rock-500">{text.routeType}</dt>
            <dd className="flex items-center gap-1">
              <RouteTypeIcon type={tour.routeType} />
              {text.routeTypes[tour.routeType]}
            </dd>
          </div>
          {[
            { label: text.grade, value: tour.grade?.value.label ?? null },
            { label: text.ascent, value: meters(tour.ascentM) },
            { label: text.highestPoint, value: meters(tour.highestPointM) },
          ].map(({ label, value }) => (
            <div key={label}>
              <dt className="font-medium text-rock-500">{label}</dt>
              <dd className="tabular-nums">{value ?? fill(text.noSourceValue, { source: tour.site })}</dd>
            </div>
          ))}
          {withTravel && (
            <div className="col-span-2">
              <dt className="font-medium text-rock-500">{text.travel}</dt>
              <dd className="tabular-nums">
                {tour.travel ? formatHoursMinutes(tour.travel.minutes) : noTravelReason(tour, messages)}
              </dd>
            </div>
          )}
          <div className="col-span-2">
            <dt className="font-medium text-rock-500">{text.weather}</dt>
            <dd>
              <RatingValue rated={tour.weather?.value.weather ?? null} missing={missing} messages={messages} />
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="font-medium text-rock-500">{text.conditions}</dt>
            <dd>
              <RatingValue
                rated={tour.weather?.value.conditions ?? null}
                missing={tour.weather ? text.noSnowDepth : missing}
                messages={messages}
              />
            </dd>
          </div>
        </dl>
      )}
      {tour && (
        <p className="mt-3 text-xs">
          <TourPageLink
            id={tour.id}
            search={search}
            label={fill(text.allDetailsOf, { title: tour.title })}
            className="inline-block min-h-6 py-1 text-glacier-600 hover:underline"
          >
            {text.allDetails}
          </TourPageLink>
        </p>
      )}
      {routeNote && <p className="mt-3 text-xs text-rock-600">{routeNote}</p>}
      {tour && tour.moreRoutes.length > 0 && (
        <LinkList heading={moreRoutesHeading(tour, messages)}>
          <MoreRoutes tour={tour} search={search} marks={marks} onVariant={onVariant} messages={messages} />
        </LinkList>
      )}
    </Panel>
  );
}
