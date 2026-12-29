import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { formatHoursMinutes, formatMeters } from "@/lib/format";
import { fill, getMessages, type Locale } from "@/lib/i18n";
import { apiPath, localePath } from "@/lib/i18n/locale";
import {
  combinedTourPath,
  dateChoices,
  parseTourSearch,
  swissDate,
  tourPagePath,
  tourSearchQuery,
} from "@/lib/tour-search";
import { noticeShapes } from "@/lib/notices/shapes";
import { parseStages, stagesParam } from "@/lib/tours/combined";
import { searchCombinedTour } from "@/server/search";
import { CombinedStages } from "@/app/components/CombinedStages";
import { StationSelect } from "@/app/components/StationSelect";
import { TourPageTop } from "@/app/components/TourPageTop";
import { DateSelect } from "@/app/components/DateSelect";
import { dayLabel } from "@/app/components/day-label";
import { TripJourneys } from "@/app/components/Journeys";
import { ShowOnMap } from "@/app/components/map/TourPageMap";
import { hasStages, StagesOverview } from "@/app/components/StagesOverview";
import { pageLocale } from "@/app/page-locale";
import { pageMetadata } from "@/app/seo";

/** A tour the visitor puts together from stages. The URL holds it, so it can be bookmarked and shared; nothing is stored. */

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const load = cache((stages: string, date: string | null, from: string | null, locale: Locale) => {
  const refs = parseStages(stages);
  return refs && searchCombinedTour(refs, { date, from }, swissDate(new Date()), locale);
});

export async function generateMetadata(): Promise<Metadata> {
  const locale = await pageLocale();
  const messages = getMessages(locale);
  return pageMetadata({
    locale,
    path: "/tour/combined",
    title: messages.combined.title,
    description: messages.meta.description,
    noindex: true,
  });
}

export default async function CombinedTourPage({ searchParams }: Props) {
  const [locale, query] = await Promise.all([pageLocale(), searchParams]);
  const { date: asked, from } = parseTourSearch(query);
  const search = { date: asked, from };
  const found = typeof query.stages === "string" ? await load(query.stages, asked, from, locale) : null;
  if (!found) {
    notFound();
  }
  const { combined, activity, origin, date, travelDates } = found;
  const { refs, stages, out, back } = combined;
  const [first] = refs;
  if (refs.length === 1 && first) {
    redirect(localePath(locale, tourPagePath(first.id, search)));
  }
  const messages = getMessages(locale);
  const text = messages.combined;
  const today = swissDate(new Date());
  const dates = dateChoices(today, travelDates?.lastDate ?? null, date).map((choice) => ({
    date: choice,
    label: dayLabel(choice, today, messages),
    href: localePath(locale, combinedTourPath(refs, { ...search, date: choice })),
  }));
  const withoutLine = [...new Set(stages.flatMap(({ tour }) => (tour.hasLine ? [] : [`«${tour.title}»`])))];
  const meters = (value: number | null) => (value === null ? text.unknown : formatMeters(value, messages.intlLocale));
  const minutes =
    out.travel && back.travel
      ? [out.travel, back.travel].reduce((sum, { leg }) => sum + leg.arrival - leg.departure, 0)
      : null;
  const dayCount = (stages.at(-1)?.day ?? 0) + 1;
  const totals = [
    [text.duration, dayCount === 1 ? text.oneDay : fill(text.days, { days: dayCount })],
    [messages.tour.ascent, meters(combined.ascentM)],
    [messages.tour.descent, meters(combined.descentM)],
    ...(minutes === null ? [] : [[messages.tour.travel, formatHoursMinutes(minutes)]]),
  ];
  return (
    <>
      <ShowOnMap
        id={null}
        activity={activity}
        routeIds={[...new Set(refs.map(({ id }) => id))]}
        notices={noticeShapes(stages.map(({ tour }) => tour))}
        {...search}
      />
      <TourPageTop
        back={`/${tourSearchQuery({ ...parseTourSearch({}), activity, ...search })}`}
        activity={activity}
        title={text.title}
        // With the station too, as chosen on the page.
        sharePath={localePath(locale, combinedTourPath(refs, { date, from: search.from }))}
        // The stages without a line are left out.
        gpxPath={
          withoutLine.length < stages.length
            ? apiPath(locale, `/api/tours/combined/gpx?stages=${stagesParam(refs)}`)
            : null
        }
        fields={
          <>
            <DateSelect
              label={text.firstDay}
              date={date}
              dates={dates}
              fields={{ stages: stagesParam(refs), from }}
              messages={messages}
            />
            <StationSelect station={origin} messages={messages} />
          </>
        }
        note={
          withoutLine.length > 0 && (
            <p className="text-sm text-rock-600">{fill(text.gpxWithout, { titles: withoutLine.join(", ") })}</p>
          )
        }
        className="space-y-6"
        messages={messages}
      >
        <section className="text-sm">
          <h2 className="mb-2 font-semibold text-rock-700">{text.total}</h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
            {totals.map(([label, value]) => (
              <div key={label}>
                <dt className="font-medium text-rock-500">{label}</dt>
                <dd className="text-rock-800 tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2 className="mb-2 font-semibold text-rock-700">{text.stages}</h2>
          <CombinedStages combined={combined} search={search} messages={messages} />
        </section>
        {hasStages(combined.open) && (
          <section>
            <h2 className="mb-2 font-semibold text-rock-700">{messages.tour.sections.stages}</h2>
            <StagesOverview chosen={refs} stages={combined.open} search={search} messages={messages} />
          </section>
        )}
        <section className="text-sm">
          <h2 className="mb-2 font-semibold text-rock-700">{messages.tour.sections.travel}</h2>
          <TripJourneys out={out} back={back} origin={origin} messages={messages} />
        </section>
      </TourPageTop>
    </>
  );
}
