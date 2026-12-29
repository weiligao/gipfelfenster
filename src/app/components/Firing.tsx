import { formatAsOf } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { TourFiring, ZoneFiring } from "@/lib/notices/firing";
import type { Sourced } from "@/lib/sourced";
import { ExternalLink } from "./ExternalLink";
import { kilometers } from "./notice-texts";
import { WarningIcon } from "./WarningIcon";

/** Which part of the tour is in the zone: what the map shows, in words. */
function insidePart({ parts, waypoints }: ZoneFiring, messages: Messages): string {
  return parts.length > 0
    ? fill(messages.firing.onRoute, { parts: kilometers(parts, messages) })
    : fill(messages.closures.atWaypoints, { names: waypoints.join(", ") });
}

const rangePage = (name: string, page: Record<Messages["locale"], string>, messages: Messages) => (
  <ExternalLink href={page[messages.locale]} label={fill(messages.firing.pageOf, { name })} messages={messages}>
    {messages.firing.page}
  </ExternalLink>
);

/** Firing in a zone, with its times and where it is on the route: the same on the tour's page and in the note. */
export function FiringText({
  zone,
  title: Title,
  messages,
}: {
  zone: ZoneFiring;
  title: "h3" | "p";
  messages: Messages;
}) {
  const text = messages.firing;
  const times = zone.times.map(({ from, to }) => `${from}–${to}`).join(", ");
  return (
    <div className="min-w-0 space-y-1">
      <Title className="font-medium">
        {fill(text.range, { name: zone.range })}, {zone.zone}: {fill(text.times, { times })}
      </Title>
      <p>{insidePart(zone, messages)}</p>
      <p>
        {/* The notice covers the days around too, so the range's page only stands in for a missing one. */}
        {zone.notice ? (
          <ExternalLink
            href={zone.notice[messages.locale]}
            label={fill(text.noticeOf, { name: `${zone.range}, ${zone.zone}` })}
            messages={messages}
          >
            {text.notice}
          </ExternalLink>
        ) : (
          rangePage(zone.range, zone.page, messages)
        )}
      </p>
    </div>
  );
}

export const zoneKey = ({ page, zone }: ZoneFiring) => page.de + zone;

/** When the notices were read, and on a day with firing where to find out how to pass. The legal page credits the source. */
export function firingAsOf({ value, asOf }: Sourced<TourFiring>, messages: Messages): string {
  const read = fill(messages.firing.asOf, { time: formatAsOf(asOf, messages.intlLocale) });
  return value.firing.length > 0 ? `${read} ${messages.firing.passing}` : read;
}

/** The day's firing in the danger zones a tour leads through, then the ranges without any, with the way to each notice. */
export function Firing({
  firing: sourced,
  hasLine,
  messages,
}: {
  firing: Sourced<TourFiring>;
  hasLine: boolean;
  messages: Messages;
}) {
  const text = messages.firing;
  const { ranges, isPublished, firing } = sourced.value;
  const quiet = ranges.filter(({ page }) => firing.every((zone) => zone.page.de !== page.de));
  return (
    <div className="max-w-3xl space-y-3 text-rock-800">
      {ranges.length === 0 ? (
        <p>{text.noZone}</p>
      ) : (
        <ul className="space-y-3">
          {firing.map((zone) => (
            <li key={zoneKey(zone)} className="flex gap-2">
              <WarningIcon />
              <FiringText zone={zone} title="h3" messages={messages} />
            </li>
          ))}
          {quiet.map(({ name, page }) => (
            <li key={page.de} className="space-y-1">
              <h3 className="font-medium">{fill(text.range, { name })}</h3>
              <p>{isPublished ? text.none : text.notPublished}</p>
              <p>{rangePage(name, page, messages)}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="text-rock-500">
        {!hasLine && <p>{messages.closures.waypointsOnly}</p>}
        <p>{firingAsOf(sourced, messages)}</p>
      </div>
    </div>
  );
}
