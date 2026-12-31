"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useRef, useState, type ReactNode } from "react";
import { formatHoursMinutes, formatMeters } from "@/lib/format";
import { gradeIn } from "@/lib/grades";
import { fill, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { tourPagePath } from "@/lib/tour-search";
import { hasStops, type FavoriteDay, type FavoriteTour } from "@/lib/tours/favorites";
import { climbNoteText, ClimbValue } from "./ClimbValue";
import { dayLabel } from "./day-label";
import { FavoriteButton } from "./FavoriteButton";
import { rememberPlace } from "./list-place";
import { LinkProgress } from "./LoadingBar";
import { NoticeMark } from "./NoticeMark";
import { RatingNote } from "./RatingNote";
import { TitleText } from "./TitleText";
import { dayValues } from "./TourDetails";
import { removeFavorite, useMarks, type MarkedTour } from "./useMarks";

/** A favorite's card with its star. Without the star it goes at once, and is back if that couldn't be saved or is undone. */
function Card({
  tour,
  heading,
  messages,
  children,
}: {
  tour: MarkedTour;
  heading: ReactNode;
  messages: Messages;
  children?: ReactNode;
}) {
  const router = useRouter();
  const item = useRef<HTMLLIElement>(null);
  const [isRemoved, setIsRemoved] = useState(false);
  const isFavorite = useMarks().get(tour.id) === "favorites";
  const remove = async (signIn: () => void) => {
    // Its star goes with it: on to that of a card beside it, or to the page's title.
    const beside = item.current?.nextElementSibling ?? item.current?.previousElementSibling;
    (beside?.querySelector("button") ?? document.querySelector("h1"))?.focus();
    setIsRemoved(true);
    if (await removeFavorite(tour, signIn)) {
      router.refresh();
    } else {
      setIsRemoved(false);
    }
  };
  if (isRemoved && !isFavorite) {
    return null;
  }
  return (
    <li ref={item} className="rounded-lg border border-rock-200 bg-surface px-3 py-3 sm:px-4">
      <div className="flex items-start gap-1">
        <div className="-mt-1 -ml-1.5">
          <FavoriteButton tour={tour} onClick={(signIn) => void remove(signIn)} messages={messages} />
        </div>
        <div className="min-w-0">{heading}</div>
      </div>
      {children}
    </li>
  );
}

/** The travel time, or in a few words why there is none. */
function travelText(day: FavoriteDay, { favorites, results, tour }: Messages): string {
  if (day.travel) {
    return `${tour.travel} ${formatHoursMinutes(day.travel.minutes)}`;
  }
  if (!hasStops(day)) {
    return favorites.noStop;
  }
  return day.withTravel ? results.leftOutBy.connection : favorites.noTravel;
}

function Day({
  tour,
  day,
  today,
  from,
  place,
  messages,
}: {
  tour: FavoriteTour;
  day: FavoriteDay;
  today: string;
  from: string | null;
  place: string;
  messages: Messages;
}) {
  const label = dayLabel(day.date, today, messages);
  const { ratings } = dayValues(day, day.withWeather, messages);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 py-1.5 max-sm:border-t max-sm:border-rock-100 sm:flex-col sm:items-start sm:justify-start sm:border-l sm:border-rock-200 sm:py-0 sm:pl-3">
      <div className="flex items-center max-sm:w-full">
        {/* The tour's page on that day, which also has its variants. */}
        <Link
          href={localePath(messages.locale, tourPagePath(tour.id, { date: day.date, from }))}
          prefetch={false}
          rel="nofollow"
          aria-label={fill(messages.favorites.onDay, { title: tour.title, day: label })}
          onClick={() => rememberPlace(place)}
          className="inline-flex min-h-6 items-center font-medium text-glacier-700 hover:underline"
        >
          {label}
          <LinkProgress />
        </Link>
        <NoticeMark id={`notices-${tour.id}-${day.date}`} tour={day} messages={messages} />
      </div>
      {/* On phones at the end of the ratings' row, so that their marks stay below each other. */}
      <span className="text-xs text-rock-700 tabular-nums max-sm:order-1">{travelText(day, messages)}</span>
      <div className="flex flex-wrap items-center gap-x-3 text-xs text-rock-700 sm:w-full">
        {ratings.map(({ key, label: name, rated, shown, missing }) => (
          <div key={key} className="flex min-h-6 items-center gap-1">
            {name}
            <RatingNote
              id={`${key}-${tour.id}-${day.date}`}
              label={name}
              rated={rated}
              shown={shown}
              missing={missing}
              align="start"
              messages={messages}
            />
          </div>
        ))}
      </div>
      {day.isDangerUnknown && (
        <span className="w-full text-xs text-rock-600 max-sm:order-2">{messages.favorites.dangerUnknown}</span>
      )}
    </li>
  );
}

/** A favorite with every day of the forecast side by side, on phones below each other. */
export function FavoriteCard({
  tour,
  today,
  from,
  place,
  messages,
}: {
  tour: FavoriteTour;
  today: string;
  from: string | null;
  /** The page's own path, to come back to from a tour's page. */
  place: string;
  messages: Messages;
}) {
  const climb = (key: "ascent" | "descent", value: FavoriteTour["ascentM"]) =>
    value && (
      <>
        {messages.tour[key]}{" "}
        <ClimbValue
          id={`${key}-${tour.id}`}
          label={messages.tour[key]}
          // The unit stays with its number.
          value={formatMeters(value.value, messages.intlLocale).replaceAll(" ", "\u00a0")}
          note={climbNoteText(tour, key, messages)}
          align="start"
          messages={messages}
        />
      </>
    );
  const facts = [
    messages.filters.activities[tour.activity],
    tour.grade && gradeIn(messages, tour.grade.value.label),
    climb("ascent", tour.ascentM),
    climb("descent", tour.descentM),
  ].filter(Boolean);
  return (
    <Card
      tour={tour}
      messages={messages}
      heading={
        <>
          <h2 className="font-medium text-rock-900">
            <TitleText of={tour} messages={messages} />
          </h2>
          {/* Not a paragraph: a note is a block. */}
          <div className="text-xs text-rock-600">
            {facts.map((fact, i) => (
              <Fragment key={i}>
                {i > 0 && " · "}
                {fact}
              </Fragment>
            ))}
          </div>
        </>
      }
    >
      <ul className="mt-2 text-sm sm:grid sm:auto-cols-fr sm:grid-flow-col">
        {tour.days.map((day) => (
          <Day key={day.date} tour={tour} day={day} today={today} from={from} place={place} messages={messages} />
        ))}
      </ul>
    </Card>
  );
}

/** A favorite its source no longer has: only its title is left, to remove it. */
export function GoneFavorite({ tour, messages }: { tour: MarkedTour; messages: Messages }) {
  return (
    <Card
      tour={tour}
      messages={messages}
      heading={
        <>
          <h2 className="font-medium text-rock-700">{tour.title}</h2>
          <p className="text-xs text-rock-600">{messages.favorites.gone}</p>
        </>
      }
    />
  );
}
