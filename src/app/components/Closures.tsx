"use client";

import type { ReactNode } from "react";
import { formatAsOf, formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { TourClosure } from "@/lib/notices/closures";
import type { Sourced } from "@/lib/sourced";
import { ExternalLink } from "./ExternalLink";
import { Tooltip } from "./Tooltip";
import { WarningIcon } from "./WarningIcon";

/** The closures on a tour's page, and the way there. */
export const CLOSURES_ID = "closures";
export const CLOSURES_HASH = `#${CLOSURES_ID}`;

const detourText = ({ hasDetour }: TourClosure, messages: Messages) =>
  hasDetour ? messages.closures.withDetour : messages.closures.withoutDetour;

/** Beside a tour's title: a warning sign that opens a note with its closures. Nothing without one. */
export function ClosureNote({
  id,
  closures,
  messages,
  children,
}: {
  id: string;
  closures: readonly TourClosure[];
  messages: Messages;
  /** The link to the closures on the tour's page. */
  children: ReactNode;
}) {
  const text = messages.closures;
  if (closures.length === 0) {
    return null;
  }
  return (
    <span className="ml-1.5 inline-block">
      <Tooltip
        id={id}
        look="icon"
        label={text.note}
        align="start"
        closeLabel={messages.common.close}
        trigger={
          <>
            <WarningIcon className="h-4 w-4" />
            <span className="sr-only">{text.note}</span>
          </>
        }
      >
        <p className="font-medium">{text.note}</p>
        <ul className="mt-1 space-y-1">
          {closures.map((closure) => {
            const { title, dates } = closure.texts[messages.locale];
            return (
              <li key={closure.mapUrl + title}>
                {title}: {dates}. {detourText(closure, messages)}
              </li>
            );
          })}
        </ul>
        {children}
      </Tooltip>
    </span>
  );
}

/** Which part of the tour is closed: what the map's dashed line shows, in words. */
function closedPart({ stretches, waypoints }: TourClosure, messages: Messages): string {
  const text = messages.closures;
  if (stretches.length === 0) {
    return fill(text.atWaypoints, { names: waypoints.join(", ") });
  }
  const km = (value: number) => formatNumber(Math.round(value * 10) / 10, messages.intlLocale);
  const parts = stretches.map(({ fromKm, toKm }) => {
    const [from, to] = [km(fromKm), km(toKm)];
    // Under 100 m both can round to the same.
    return from === to ? fill(text.place, { at: from }) : fill(text.stretch, { from, to });
  });
  return fill(text.onRoute, { parts: parts.join(", ") });
}

/** A tour's closures on the day, in the source's words, with where each is on the route. */
export function Closures({
  closures,
  hasLine,
  messages,
}: {
  closures: Sourced<TourClosure[]>;
  hasLine: boolean;
  messages: Messages;
}) {
  const text = messages.closures;
  return (
    <div className="max-w-3xl space-y-3 text-rock-800">
      {closures.value.length === 0 ? (
        <p>{text.none}</p>
      ) : (
        <ul className="space-y-3">
          {closures.value.map((closure) => {
            const { title, reason, dates, text: words, url } = closure.texts[messages.locale];
            return (
              <li key={closure.mapUrl + title} className="flex gap-2">
                <WarningIcon />
                <div className="min-w-0 space-y-1">
                  <h3 className="font-medium">
                    {text.closed}: {title}
                  </h3>
                  <p>
                    {[reason, dates].filter(Boolean).join(" · ")}. {detourText(closure, messages)}
                  </p>
                  {words && <p className="break-words whitespace-pre-line">{words}</p>}
                  <p>{closedPart(closure, messages)}</p>
                  <p className="flex flex-wrap gap-x-4 gap-y-1">
                    {url && (
                      <ExternalLink href={url} label={fill(text.documentOf, { title })} messages={messages}>
                        {text.document}
                      </ExternalLink>
                    )}
                    <ExternalLink href={closure.mapUrl} label={fill(text.onMapOf, { title })} messages={messages}>
                      {text.onMap}
                    </ExternalLink>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="text-rock-500">
        {!hasLine && <p>{text.waypointsOnly}</p>}
        <p>{text.incomplete}</p>
        <p>
          {fill(text.source, { source: closures.source.name, time: formatAsOf(closures.asOf, messages.intlLocale) })}
        </p>
      </div>
    </div>
  );
}
