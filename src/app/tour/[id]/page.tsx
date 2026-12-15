import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { formatDay, formatHoursMinutes } from "@/lib/format";
import { fill, getMessages } from "@/lib/i18n";
import { dateChoices, nextDay, parseDate, swissDate } from "@/lib/tour-search";
import { ORIGINS } from "@/lib/travel/origins";
import { searchTour } from "@/server/search";
import { BackToHomeLink } from "@/app/components/BackToHomeLink";
import { BrandHeader } from "@/app/components/BrandHeader";
import { CopyLinkButton } from "@/app/components/CopyLinkButton";
import { DateSelect } from "@/app/components/DateSelect";
import { ExternalLink } from "@/app/components/ExternalLink";
import { TourDetails, tourRatings } from "@/app/components/TourDetails";
import { WarningIcon } from "@/app/components/WarningIcon";
import { pageMetadata } from "@/app/seo";

/**
 * One tour on one day, to share: /tour/<id>?date=YYYY-MM-DD (tomorrow without a date). The
 * id is the leg's, which the import keeps for as long as Camptocamp keeps the route.
 */

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

// The public site's origin; user-chosen home stations come later (docs/ROADMAP.md).
const origin = ORIGINS[0];

/** Shared by the metadata and the page, so one request loads the tour once. */
const load = cache(async (id: string, date: string | null) =>
  /^\d+$/.test(id) ? searchTour(Number(id), date, origin, swissDate(new Date())) : null,
);

async function request({ params, searchParams }: Props) {
  const { id } = await params;
  const value = (await searchParams).date;
  const date = parseDate(Array.isArray(value) ? (value[0] ?? "") : (value ?? ""));
  return { id, day: await load(id, date) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { id, day } = await request(props);
  const messages = getMessages("de");
  const text = messages.tourPage;
  if (!day) {
    return { title: text.notFoundTitle, robots: { index: false } };
  }
  const { tour } = day;
  const parts = [
    tour.travel && fill(text.travel, { time: formatHoursMinutes(tour.travel.minutes), origin: origin.name }),
    ...tourRatings(tour, day.withWeather, messages).map(
      ({ label, rated }) => rated && fill(text.rating, { label, rating: messages.tour.ratings[rated.rating] }),
    ),
  ].filter((part) => part !== null);
  return pageMetadata({
    path: `/tour/${id}`,
    title: fill(text.title, { title: tour.title, date: formatDay(day.date, messages.intlLocale) }),
    description: parts.length > 0 ? parts.join(" · ") : messages.meta.description,
  });
}

export default async function TourPage(props: Props) {
  const { day } = await request(props);
  if (!day) {
    notFound();
  }
  const messages = getMessages("de");
  const text = messages.tourPage;
  const { tour } = day;
  const today = swissDate(new Date());
  const tomorrow = nextDay(today);
  const dayLabel = (date: string) => {
    const label = formatDay(date, messages.intlLocale);
    if (date === today) {
      return `${messages.filters.today}, ${label}`;
    }
    return date === tomorrow ? `${messages.filters.tomorrow}, ${label}` : label;
  };
  const dates = dateChoices(today, day.travelDates?.lastDate ?? null, day.date).map(
    (date) => [date, dayLabel(date)] as const,
  );
  return (
    <>
      <BrandHeader messages={messages} />
      <main id="main-content" className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6">
        <BackToHomeLink
          messages={messages}
          href={`/?activity=${tour.activity}&date=${day.date}`}
          label={text.back}
          className="self-start"
        />
        <aside
          aria-label={messages.disclaimer.title}
          className="flex items-start gap-3 rounded-lg border border-rock-200 bg-surface px-4 py-3 text-sm text-rock-700"
        >
          <WarningIcon className="mt-px h-5 w-5" />
          <p>{messages.disclaimer.text}</p>
        </aside>
        <article className="space-y-4 rounded-lg border border-rock-200 bg-surface px-4 py-5 sm:px-6">
          <header className="space-y-3">
            <h1 className="text-xl font-semibold text-rock-900 sm:text-2xl">{tour.title}</h1>
            <CopyLinkButton
              path={`/tour/${tour.id}?date=${day.date}`}
              labels={{
                copy: messages.tour.copyLink,
                accessible: fill(messages.tour.copyLinkLabel, { title: tour.title }),
                copied: messages.tour.copied,
              }}
            />
            <p className="text-sm text-rock-600">
              {fill(text.subtitle, {
                activity: messages.filters.activities[tour.activity],
                date: formatDay(day.date, messages.intlLocale),
              })}
            </p>
            <DateSelect dates={dates} date={day.date} labels={{ date: messages.filters.date, show: text.showDate }} />
          </header>
          {!day.withTravel && (
            <p role="status" className="rounded-md bg-rock-50 px-3 py-2 text-sm text-rock-700">
              {fill(messages.results.noTravel, { date: formatDay(day.date, messages.intlLocale) })}
            </p>
          )}
          <TourDetails
            tour={tour}
            origin={origin}
            date={day.date}
            withTravel={day.withTravel}
            withWeather={day.withWeather}
            messages={messages}
          />
          <footer className="border-t border-rock-200 pt-4 text-sm text-rock-600">
            <ExternalLink href={tour.url} messages={messages}>
              {text.onCamptocamp}
            </ExternalLink>
            <span> · {text.camptocampCredit}</span>
          </footer>
        </article>
      </main>
    </>
  );
}
