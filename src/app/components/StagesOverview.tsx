import Link from "next/link";
import type { ReactNode } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { tourPagePath, type TourSearch } from "@/lib/tour-search";
import type { OtherRoute, TourStages } from "@/lib/tours/summary";
import { variantFacts } from "./tour-texts";

/** Whether there is a tour right before or after. */
export function hasStages({ connections, series }: TourStages): boolean {
  return connections.length > 0 || series.length > 0;
}

/** A list that opens below its count, without JavaScript too. */
function More({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="mt-1">
      <summary className="min-h-6 w-fit cursor-pointer py-0.5 text-glacier-600 hover:underline">{summary}</summary>
      {children}
    </details>
  );
}

/** What comes before and after a tour: its neighbors in a signposted route, and tours that share its start or end at a hut, summit or pass. */
export function StagesOverview({
  tourId,
  stages: { connections, series },
  search,
  messages,
}: {
  tourId: number;
  stages: TourStages;
  search: Pick<TourSearch, "date" | "from">;
  messages: Messages;
}) {
  const text = messages.tour.stages;
  const link = (id: number, title: string) => (
    <Link
      href={tourPagePath(id, search)}
      prefetch={false}
      rel="nofollow"
      className="inline-block min-h-6 text-glacier-600 hover:underline"
    >
      {title}
    </Link>
  );
  const described = (route: OtherRoute) => (
    <>
      {link(route.id, route.title)}
      <span className="text-rock-600">{variantFacts(route, messages).map((fact) => ` · ${fact}`)}</span>
    </>
  );
  /** The first tour, and the others when one opens them. */
  const row = (key: string, label: string, first: OtherRoute, others: OtherRoute[], more: string) => (
    <div key={key} className="gap-x-4 py-2 sm:grid sm:grid-cols-[14rem_1fr]">
      <dt className="text-rock-600">{label}</dt>
      <dd>
        {described(first)}
        {others.length > 0 && (
          <More summary={fill(more, { count: others.length })}>
            <ul className="space-y-1 border-l-2 border-rock-200 py-1 pl-3">
              {others.map((route) => (
                <li key={route.id}>{described(route)}</li>
              ))}
            </ul>
          </More>
        )}
      </dd>
    </div>
  );
  return (
    <div className="max-w-4xl space-y-3 text-sm text-rock-800">
      {series.map(({ name, previous, next, stages }) => (
        <div key={name}>
          <h3 className="font-medium">{name}</h3>
          <dl className="divide-y divide-rock-100">
            {previous && row("previous", text.previous, previous.route, previous.variants, text.variants)}
            {next && row("next", text.next, next.route, next.variants, text.variants)}
          </dl>
          <More summary={fill(text.all, { count: stages.length })}>
            <ol className="space-y-1 py-1">
              {stages.map(({ id, number, title }) => (
                <li key={id} className="flex gap-2">
                  <span className="w-6 shrink-0 text-right text-rock-600 tabular-nums">{number}</span>
                  {id === tourId ? (
                    <span aria-current="page" className="font-semibold">
                      {title}
                    </span>
                  ) : (
                    link(id, title)
                  )}
                </li>
              ))}
            </ol>
          </More>
        </div>
      ))}
      {connections.length > 0 && (
        <dl className="divide-y divide-rock-100">
          {connections.map(({ relation, place, routes: [first, ...others] }) =>
            first ? row(relation, fill(text[relation], { place }), first, others, text.more) : null,
          )}
        </dl>
      )}
    </div>
  );
}
