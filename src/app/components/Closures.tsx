import { formatAsOf } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { TourClosure } from "@/lib/notices/closures";
import { inLanguage } from "@/lib/notices/translated";
import type { Sourced } from "@/lib/sourced";
import { ExternalLink } from "./ExternalLink";
import { NoticeIcon } from "./NoticeIcon";
import { kilometers } from "./notice-texts";

/** Which part of the tour is closed: what the map's dashed line shows, in words. */
function closedPart({ stretches, waypoints }: TourClosure, messages: Messages): string {
  const text = messages.closures;
  return stretches.length > 0
    ? fill(text.onRoute, { parts: kilometers(stretches, messages) })
    : fill(text.atWaypoints, { names: waypoints.join(", ") });
}

/** A closure in the source's words, with where it is on the route: the same on the tour's page and in the note. */
export function ClosureText({
  closure,
  title: Title,
  messages,
}: {
  closure: TourClosure;
  title: "h3" | "p";
  messages: Messages;
}) {
  const text = messages.closures;
  const { title, reason, dates, text: words, url } = inLanguage(closure.texts, messages.locale);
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

export const closureKey = ({ mapUrl, texts }: TourClosure) => mapUrl + texts.de.title;

/** When the closures were read. The legal page credits the source. */
export const closuresAsOf = ({ asOf }: Sourced<TourClosure[]>, messages: Messages) =>
  fill(messages.closures.asOf, { time: formatAsOf(asOf, messages.intlLocale) });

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
            <li key={closureKey(closure)} className="flex gap-2">
              <NoticeIcon kind="closure" />
              <ClosureText closure={closure} title="h3" messages={messages} />
            </li>
          ))}
        </ul>
      )}
      <div className="text-rock-500">
        {!hasLine && <p>{text.waypointsOnly}</p>}
        <p>{closuresAsOf(closures, messages)}</p>
      </div>
    </div>
  );
}
