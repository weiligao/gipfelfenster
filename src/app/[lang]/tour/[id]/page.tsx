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
import { StagesTable } from "@/app/components/StagesTable";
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
    tour.grade && gradeIn(messages, tour.grade.value.label),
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
    surface,
    wildlife,
    localSite,
    stages,
    waypoints,
    out,
    back,
    search,
    origin,
    date,
    travelDates,
    withTravel,
    withWeather,
    forecast,
    bulletin,
  } = await request(props);
  const messages = getMessages(locale);
  const today = swissDate(new Date());
  const dates = dateChoices(today, travelDates?.lastDate ?? null, date).map((choice) => ({
    date: choice,
    label: dayLabel(choice, today, messages),
    href: localePath(locale, tourPagePath(tour.id, { ...search, date: choice })),
  }));
  const list = `/${tourSearchQuery({ ...parseTourSearch({}), activity: tour.activity, ...search })}`;
  const shown = { search, withTravel, withWeather, messages };
  const sections = [
    {
      heading: moreRoutesHeading(tour, messages),
      routes: tour.moreRoutes,
      table: <VariantsTable tour={tour} {...shown} />,
    },
    {
      heading: messages.tour.sections.previousStages,
      routes: stages.previous,
      table: <StagesTable kind="previous" tour={tour} stages={stages} {...shown} />,
    },
    {
      heading: messages.tour.sections.nextStages,
      routes: stages.next,
      table: <StagesTable kind="next" tour={tour} stages={stages} {...shown} />,
    },
  ].filter(({ routes }) => routes.length > 0);
  return (
    <>
      <ShowOnMap
        id={tour.id}
        activity={tour.activity}
        routeIds={tour.group}
        stages={{ previous: stages.previous.map(({ id }) => id), next: stages.next.map(({ id }) => id) }}
        notices={noticeShapes(tour, wildlife?.value)}
        forecast={forecast}
        bulletin={bulletin}
        {...search}
      />
      <TourPageTop
        id={tour.id}
        back={list}
        activity={tour.activity}
        title={tour}
        // With the station too, as chosen on the page.
        sharePath={localePath(locale, tourPagePath(tour.id, { date, from: search.from }))}
        // Without a line there is none; the map says so.
        gpxPath={tour.hasLine ? apiPath(locale, `/api/tours/${tour.id}/gpx`) : null}
        fields={
          <>
            <DateSelect date={date} dates={dates} from={search.from} messages={messages} />
            <StationSelect station={origin} messages={messages} />
          </>
        }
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
          surface={surface}
          wildlife={wildlife}
          localSite={localSite}
          trip={{ out, back }}
          waypoints={waypoints}
          withTravel={withTravel}
          withWeather={withWeather}
          origin={origin}
          date={date}
          messages={messages}
          otherTours={
            sections.length > 0 &&
            sections.map(({ heading, table }) => (
              <section key={heading}>
                <h2 className="mb-2 font-semibold text-rock-700">{heading}</h2>
                {table}
              </section>
            ))
          }
        />
      </TourPageTop>
    </>
  );
}
