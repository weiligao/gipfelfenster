"use client";

import { formatAsOf, formatNumber } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { TourClosure } from "@/lib/notices/closures";
import type { Sourced } from "@/lib/sourced";
import { ExternalLink } from "./ExternalLink";
import { Tooltip } from "./Tooltip";
import { WarningIcon } from "./WarningIcon";

/** Which part of the tour is closed: what the map's dashed line shows, in words. */
function closedPart({ stretches, waypoints }: TourClosure, messages: Messages): string {
  const text = messages.closures;
  if (stretches.length === 0) {
    return fill(text.atWaypoints, { names: waypoints.join(", ") });
  }
  const km = (value: number) => formatNumber(Math.round(value * 10) / 10, messages.intlLocale);
  const joined: { fromKm: number; toKm: number }[] = [];
  for (const { fromKm, toKm } of stretches.toSorted((a, b) => a.fromKm - b.fromKm)) {
    const last = joined.at(-1);
    // Stretches that follow one another read as one.
    if (last && fromKm - last.toKm < 0.1) {
      last.toKm = Math.max(last.toKm, toKm);
    } else {
      joined.push({ fromKm, toKm });
    }
  }
  const parts = joined.map(({ fromKm, toKm }) => {
    const [from, to] = [km(fromKm), km(toKm)];
    // Under 100 m both can round to the same.
    return from === to ? fill(text.place, { at: from }) : fill(text.stretch, { from, to });
  });
  return fill(text.onRoute, { parts: parts.join(", ") });
}

/** A closure in the source's words, with where it is on the route: the same on the tour's page and in the note. */
function ClosureText({
  closure,
  title: Title,
  messages,
}: {
  closure: TourClosure;
  title: "h3" | "p";
  messages: Messages;
}) {
  const text = messages.closures;
  const { title, reason, dates, text: words, url } = closure.texts[messages.locale];
  return (
    <div className="min-w-0 space-y-1">
      <Title className="font-medium">
        {title}: {dates}. {closure.hasDetour ? text.withDetour : text.withoutDetour}
      </Title>
      {reason && <p>{fill(text.reason, { reason })}</p>}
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
  );
}

const keyOf = ({ mapUrl, texts }: TourClosure) => mapUrl + texts.de.title;

/** When the closures were read. The legal page credits the source. */
const asOfText = ({ asOf }: Sourced<TourClosure[]>, messages: Messages) =>
  fill(messages.closures.asOf, { time: formatAsOf(asOf, messages.intlLocale) });

/** Beside a tour's title: a warning sign that opens a note with its closures. Nothing without one. */
export function ClosureNote({
  id,
  closures,
  messages,
}: {
  id: string;
  closures: Sourced<TourClosure[]> | null;
  messages: Messages;
}) {
  if (!closures?.value.length) {
    return null;
  }
  const { note } = messages.closures;
  return (
    <span className="ml-1.5 inline-block">
      <Tooltip
        id={id}
        look="icon"
        label={note}
        align="start"
        closeLabel={messages.common.close}
        trigger={
          <>
            <WarningIcon className="h-4 w-4" />
            <span className="sr-only">{note}</span>
          </>
        }
      >
        <p className="font-semibold">{note}</p>
        {/* A tour can have several, each with a long text. */}
        <div className="mt-1 max-h-[60vh] space-y-2 overflow-y-auto">
          {closures.value.map((closure) => (
            <ClosureText key={keyOf(closure)} closure={closure} title="p" messages={messages} />
          ))}
          <p className="text-rock-500">{asOfText(closures, messages)}</p>
        </div>
      </Tooltip>
    </span>
  );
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
          {closures.value.map((closure) => (
            <li key={keyOf(closure)} className="flex gap-2">
              <WarningIcon />
              <ClosureText closure={closure} title="h3" messages={messages} />
            </li>
          ))}
        </ul>
      )}
      <div className="text-rock-500">
        {!hasLine && <p>{text.waypointsOnly}</p>}
        <p>{asOfText(closures, messages)}</p>
      </div>
    </div>
  );
}
