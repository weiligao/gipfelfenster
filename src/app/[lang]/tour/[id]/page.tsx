import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { gradeIn } from "@/lib/grades";
import { formatMeters } from "@/lib/format";
import { getMessages, type Locale } from "@/lib/i18n";
import { apiPath, localePath } from "@/lib/i18n/locale";
import { noticeShapes } from "@/lib/notices/shapes";
import { dateChoices, parseTourSearch, swissDate, tourPagePath, tourSearchQuery } from "@/lib/tour-search";
import { searchTourPage } from "@/server/search";
import { TourPageTop } from "@/app/components/TourPageTop";
import { DateSelect } from "@/app/components/DateSelect";
import { dayLabel } from "@/app/components/day-label";
import { ShowOnMap } from "@/app/components/map/TourPageMap";
import { hasStages, StagesOverview } from "@/app/components/StagesOverview";
import { StationSelect } from "@/app/components/StationSelect";
import { TourDetails } from "@/app/components/TourDetails";
import { moreRoutesHeading } from "@/app/components/tour-texts";
import { VariantsTable } from "@/app/components/VariantsTable";
import { pageLocale } from "@/app/page-locale";
import { pageMetadata } from "@/app/seo";

/** One tour on one day, to look at closely, bookmark or share. The import keeps the ID as long as the source keeps the route. */

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** Shared by the metadata and the page, so one request loads the tour once. */
const load = cache((id: string, date: string | null, from: string | null, locale: Locale) =>
  searchTourPage(Number(id), { date, from }, swissDate(new Date()), locale),
);

async function request({ params, searchParams }: Props) {
  const [locale, { id }, query] = await Promise.all([pageLocale(), params, searchParams]);
  const { date, from } = parseTourSearch(query);
  const found = await load(id, date, from, locale);
  if (!found) {
    notFound();
  }
  if ("listedAs" in found) {
    redirect(localePath(locale, tourPagePath(found.listedAs, { date, from })));
  }
  return { ...found, locale, search: { date, from } };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { tour, locale } = await request(props);
  const messages = getMessages(locale);
  // For link previews: only what stays the same from day to day.
  const facts = [
    messages.filters.activities[tour.activity],
    tour.grade && gradeIn(messages.locale, tour.grade.value.label),
    tour.ascentM && `${messages.tour.ascent} ${formatMeters(tour.ascentM.value, messages.intlLocale)}`,
  ].filter(Boolean);
  return pageMetadata({
    locale,
    path: tourPagePath(tour.id, { date: null, from: null }),
    title: tour.title,
    description: facts.join(" · "),
    // Tens of thousands of pages with the sources' own data: the sources should be found instead.
    noindex: true,
  });
}

export default async function TourPage(props: Props) {
  const {
    locale,
    tour,
    stated,
    wildlife,
    stages,
    out,
    back,
    search,
    origin,
    date,
    travelDates,
    withTravel,
    withWeather,
  } = await request(props);
  const messages = getMessages(locale);
  const today = swissDate(new Date());
  const dates = dateChoices(today, travelDates?.lastDate ?? null, date).map((choice) => ({
    date: choice,
    label: dayLabel(choice, today, messages),
    href: localePath(locale, tourPagePath(tour.id, { ...search, date: choice })),
  }));
  const list = `/${tourSearchQuery({ ...parseTourSearch({}), activity: tour.activity, ...search })}`;
  return (
    <>
      <ShowOnMap
        id={tour.id}
        activity={tour.activity}
        routeIds={tour.group}
        notices={noticeShapes([tour], wildlife?.value)}
        {...search}
      />
      <TourPageTop
        back={list}
        activity={tour.activity}
        title={tour}
        // With the station too, as chosen on the page.
        sharePath={localePath(locale, tourPagePath(tour.id, { date, from: search.from }))}
        // Without a line there is none; the map says so.
        gpxPath={tour.hasLine ? apiPath(locale, `/api/tours/${tour.id}/gpx`) : null}
        fields={
          <>
            <DateSelect
              label={messages.filters.date}
              date={date}
              dates={dates}
              fields={{ from: search.from }}
              messages={messages}
            />
            <StationSelect station={origin} messages={messages} />
          </>
        }
        className="space-y-5"
        messages={messages}
      >
        {!withTravel && (
          <p role="status" className="rounded-md bg-rock-50 px-3 py-2 text-sm text-rock-700">
            {messages.tourPage.noTravel}
          </p>
        )}
        <TourDetails
          tour={tour}
          stated={stated}
          wildlife={wildlife}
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
      </TourPageTop>
    </>
  );
}
