import Link from "next/link";
import { formatDay, formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import { combinedTourPath, tourPagePath, type TourSearch } from "@/lib/tour-search";
import { MAX_OTHER_ROUTES, type CombinedTour } from "@/lib/tours/summary";
import { stageMarks } from "./map/colors";
import { CLOSURES_HASH, ClosureNote } from "./Closures";
import { RatingWithNote } from "./RatingNote";
import { RouteNumber } from "./TourLinks";
import { variantFacts } from "./tour-texts";

const change =
  "inline-block min-h-6 rounded border border-rock-300 px-1.5 text-xs leading-5.5 text-rock-700 hover:bg-rock-100";

/** The stages of a tour by day, each with its weather that day. Every change is a link, as the URL holds the tour. */
export function CombinedStages({
  combined: { refs, stages },
  search,
  messages,
}: {
  combined: CombinedTour;
  search: Pick<TourSearch, "date" | "from">;
  messages: Messages;
}) {
  const text = messages.combined;
  const marks = stageMarks(stages.map(({ tour }) => tour.id));
  const days = [...new Set(stages.map(({ day }) => day))];
  const pageWith = (changed: CombinedTour["refs"]) => {
    const [only] = changed;
    return changed.length === 1 && only ? tourPagePath(only.id, search) : combinedTourPath(changed, search);
  };
  const meters = (value: number | null) => (value === null ? text.unknown : formatMeters(value, messages.intlLocale));
  return (
    <div className="space-y-5 text-sm text-rock-800">
      {days.map((day) => (
        <section key={day}>
          <h3 className="mb-2 font-medium text-rock-900">
            {fill(text.day, {
              day: day + 1,
              date: formatDay(stages.find((stage) => stage.day === day)?.date ?? "", messages.intlLocale),
            })}
          </h3>
          <ol className="space-y-4">
            {stages.map((stage, i) => {
              const { tour, way, gap, variants } = stage;
              const mark = marks.get(tour.id);
              const isFirstOfDay = stages[i - 1]?.day !== day;
              const wayText = way === "whole" ? null : text.ways[way];
              const weather = tour.weather?.value;
              const noForecast = stage.withWeather ? messages.tour.noForecastTour : messages.tour.noForecastDay;
              return (
                stage.day === day && (
                  // A tour can be there twice: up to the hut and down again.
                  <li key={i} className="space-y-2 border-l-2 border-rock-200 pl-3">
                    {gap && <p className="rounded-md bg-rock-50 px-2 py-1 text-rock-700">{fill(text.gap, gap)}</p>}
                    <div className="flex items-start gap-2">
                      {mark && <RouteNumber mark={mark} />}
                      <p className="min-w-0">
                        <Link
                          href={tourPagePath(tour.id, { ...search, date: stage.date })}
                          prefetch={false}
                          rel="nofollow"
                          className="inline-block min-h-6 text-glacier-600 hover:underline"
                        >
                          {tour.title}
                        </Link>
                        <ClosureNote id={`closures-${i}`} closures={tour.closures?.value ?? []} messages={messages}>
                          <Link
                            href={`${tourPagePath(tour.id, { ...search, date: stage.date })}${CLOSURES_HASH}`}
                            prefetch={false}
                            rel="nofollow"
                            className="inline-block min-h-6 py-1 text-glacier-600 hover:underline"
                          >
                            {messages.closures.more}
                          </Link>
                        </ClosureNote>
                        <span className="text-rock-600">
                          {[
                            wayText,
                            tour.site,
                            tour.grade?.value.label,
                            `${messages.tour.ascent} ${meters(stage.ascentM)}`,
                            `${messages.tour.descent} ${meters(stage.descentM)}`,
                          ]
                            .filter(Boolean)
                            .map((fact) => ` · ${fact}`)}
                        </span>
                      </p>
                    </div>
                    <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                      <div>
                        <dt className="font-medium text-rock-500">{messages.tour.weather}</dt>
                        <dd>
                          <RatingWithNote
                            id={`weather-${i}`}
                            label={messages.tour.weather}
                            rated={weather?.weather ?? null}
                            missing={noForecast}
                            messages={messages}
                          />
                        </dd>
                      </div>
                      <div>
                        <dt className="font-medium text-rock-500">{messages.tour.conditions}</dt>
                        <dd>
                          <RatingWithNote
                            id={`conditions-${i}`}
                            label={messages.tour.conditions}
                            rated={weather?.conditions ?? null}
                            missing={weather ? messages.tour.noSnowDepth : noForecast}
                            messages={messages}
                          />
                        </dd>
                      </div>
                    </dl>
                    <p className="flex flex-wrap gap-2">
                      {i > 0 && (
                        <Link
                          href={pageWith(refs.map((ref, j) => (j === i ? { ...ref, night: !ref.night } : ref)))}
                          prefetch={false}
                          rel="nofollow"
                          scroll={false}
                          className={change}
                        >
                          {isFirstOfDay ? text.removeNight : text.addNight}
                        </Link>
                      )}
                      <Link
                        href={pageWith(refs.filter((_, j) => j !== i))}
                        prefetch={false}
                        rel="nofollow"
                        scroll={false}
                        aria-label={fill(text.removeLabel, { title: tour.title })}
                        className={change}
                      >
                        {text.remove}
                      </Link>
                    </p>
                    {variants.length > 0 && (
                      <details>
                        <summary className="min-h-6 w-fit cursor-pointer py-0.5 text-glacier-600 hover:underline">
                          {fill(text.instead, { count: Math.min(variants.length, MAX_OTHER_ROUTES) })}
                        </summary>
                        <ul className="space-y-1 py-1 pl-3">
                          {variants.slice(0, MAX_OTHER_ROUTES).map((route) => (
                            <li key={route.id}>
                              <Link
                                href={pageWith(refs.map((ref, j) => (j === i ? { ...ref, id: route.id } : ref)))}
                                prefetch={false}
                                rel="nofollow"
                                scroll={false}
                                className="inline-block min-h-6 text-glacier-600 hover:underline"
                              >
                                {route.title}
                              </Link>
                              <span className="text-rock-600">
                                {variantFacts(route, messages).map((fact) => ` · ${fact}`)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </li>
                )
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
