import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { formatMeters } from "@/lib/format";
import { getMessages } from "@/lib/i18n";
import { dateChoices, parseTourSearch, swissDate, tourPagePath, tourSearchQuery } from "@/lib/tour-search";
import { searchTourPage } from "@/server/search";
import { BackToTours } from "@/app/components/BackToTours";
import { DateSelect } from "@/app/components/DateSelect";
import { dayLabel } from "@/app/components/day-label";
import { Disclaimer } from "@/app/components/Disclaimer";
import { GpxLink } from "@/app/components/GpxLink";
import { ShowOnMap } from "@/app/components/map/TourPageMap";
import { hasStages, StagesOverview } from "@/app/components/StagesOverview";
import { ShareButton } from "@/app/components/ShareButton";
import { StationSelect } from "@/app/components/StationSelect";
import { TourDetails } from "@/app/components/TourDetails";
import { moreRoutesHeading } from "@/app/components/tour-texts";
import { VariantsTable } from "@/app/components/VariantsTable";
import { pageMetadata } from "@/app/seo";

/** One tour on one day, to look at closely, bookmark or share. The import keeps the ID as long as the source keeps the route. */

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Shared by the metadata and the page, so one request loads the tour once. */
const load = cache((id: string, date: string | null, from: string | null) =>
  searchTourPage(Number(id), { date, from }, swissDate(new Date())),
);

async function request({ params, searchParams }: Props) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const { date, from } = parseTourSearch(query);
  const found = await load(id, date, from);
  if (!found) {
    notFound();
  }
  if ("listedAs" in found) {
    redirect(tourPagePath(found.listedAs, { date, from }));
  }
  return { ...found, search: { date, from } };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { tour } = await request(props);
  const messages = getMessages("de");
  // For link previews: only what stays the same from day to day.
  const facts = [
    messages.filters.activities[tour.activity],
    tour.grade?.value.label,
    tour.ascentM && `${messages.tour.ascent} ${formatMeters(tour.ascentM.value, messages.intlLocale)}`,
  ].filter(Boolean);
  return pageMetadata({
    path: tourPagePath(tour.id, { date: null, from: null }),
    title: tour.title,
    description: facts.join(" · "),
    // Tens of thousands of pages with the sources' own data: the sources should be found instead.
    noindex: true,
  });
}

export default async function TourPage(props: Props) {
  const { tour, stages, out, back, search, origin, date, travelDates, withTravel, withWeather } = await request(props);
  const messages = getMessages("de");
  const today = swissDate(new Date());
  const dates = dateChoices(today, travelDates?.lastDate ?? null, date).map((choice) => ({
    date: choice,
    label: dayLabel(choice, today, messages),
    href: tourPagePath(tour.id, { ...search, date: choice }),
  }));
  const list = `/${tourSearchQuery({ ...parseTourSearch({}), activity: tour.activity, ...search })}`;
  return (
    <>
      <ShowOnMap id={tour.id} activity={tour.activity} routeIds={tour.group} {...search} />
      <BackToTours fallback={list} messages={messages} />
      {/* Before the ratings, as on the home page. */}
      <Disclaimer messages={messages} />
      <article className="space-y-5 rounded-lg border border-rock-200 bg-surface px-4 py-5 sm:px-6">
        <header className="space-y-3">
          <h1 className="text-xl font-semibold text-rock-900 sm:text-2xl">{tour.title}</h1>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <DateSelect
              label={messages.filters.date}
              date={date}
              dates={dates}
              fields={{ from: search.from }}
              messages={messages}
            />
            <StationSelect station={origin} messages={messages} />
            {/* With the station too, as chosen on the page. */}
            <ShareButton
              path={tourPagePath(tour.id, { date, from: search.from })}
              title={tour.title}
              messages={messages}
            />
            {/* Without a line there is none; the map says so. */}
            {tour.hasLine && <GpxLink href={`/api/tours/${tour.id}/gpx`} messages={messages} />}
          </div>
        </header>
        {!withTravel && (
          <p role="status" className="rounded-md bg-rock-50 px-3 py-2 text-sm text-rock-700">
            {messages.tourPage.noTravel}
          </p>
        )}
        <TourDetails
          tour={tour}
          trip={{ out, back }}
          withTravel={withTravel}
          withWeather={withWeather}
          origin={origin}
          date={date}
          messages={messages}
          otherTours={
            (tour.moreRoutes.length > 0 || hasStages(stages)) && (
              <>
                {tour.moreRoutes.length > 0 && (
                  <section>
                    <h2 className="mb-2 font-semibold text-rock-700">{moreRoutesHeading(tour, messages)}</h2>
                    <VariantsTable
                      tour={tour}
                      search={search}
                      withTravel={withTravel}
                      withWeather={withWeather}
                      messages={messages}
                    />
                  </section>
                )}
                {hasStages(stages) && (
                  <section>
                    <h2 className="mb-2 font-semibold text-rock-700">{messages.tour.sections.stages}</h2>
                    <StagesOverview
                      chosen={[{ id: tour.id, night: false }]}
                      stages={stages}
                      search={search}
                      messages={messages}
                    />
                  </section>
                )}
              </>
            )
          }
        />
      </article>
    </>
  );
}
