import { formatAsOf } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { TourWildlife, WildlifeZone } from "@/lib/notices/wildlife";
import type { Sourced } from "@/lib/sourced";
import { MISSING_CANTONS } from "@/lib/sources/bafu-zones/cantons";
import { ExternalLink } from "./ExternalLink";
import { kilometers } from "./notice-texts";

const nameOf = ({ kind, name }: Pick<WildlifeZone, "kind" | "name">, messages: Messages) =>
  kind === "reserve" ? fill(messages.wildlife.reserve, { name }) : name;

/** A zone with its rule and season in the source's words (German where the page is English, which it doesn't have), and where it is on the route. */
function ZoneText({ zone, messages }: { zone: TourWildlife["zones"][number]; messages: Messages }) {
  const text = messages.wildlife;
  const { rule, extra, lang, season, isBinding, url, parts, waypoints } = zone;
  const name = nameOf(zone, messages);
  const ruleLang = messages.locale === "en" ? "de" : messages.locale;
  return (
    <li className="space-y-1">
      <h3 className="font-medium">{name}</h3>
      <p>
        {isBinding ? text.binding : text.recommended}: <span lang={ruleLang}>{rule[ruleLang]}</span>
      </p>
      {extra && (
        <p lang={lang} className="break-words">
          {extra}
        </p>
      )}
      <p>
        {text.season}: <span lang={lang}>{season}</span>
      </p>
      <p>
        {parts.length > 0
          ? fill(text.onRoute, { parts: kilometers(parts, messages) })
          : fill(messages.closures.atWaypoints, { names: waypoints.join(", ") })}
      </p>
      {url && (
        <p>
          <ExternalLink href={url} label={fill(text.pageOf, { name })} messages={messages}>
            {text.page}
          </ExternalLink>
        </p>
      )}
    </li>
  );
}

/**
 * The wildlife zones a tour leads through: those in season in full, the others in one line. Neither says whether one may
 * pass: roads and winter trails that stay open aren't in the data. Always with the official map and what is missing.
 */
export function Wildlife({
  wildlife: { value, asOf },
  hasLine,
  messages,
}: {
  wildlife: Sourced<TourWildlife>;
  hasLine: boolean;
  messages: Messages;
}) {
  const text = messages.wildlife;
  const { zones, outOfSeason, mapUrl } = value;
  const others = outOfSeason.map((zone) => `${nameOf(zone, messages)} (${zone.season})`).join(", ");
  return (
    <div className="max-w-3xl space-y-3 text-rock-800">
      {zones.length > 0 && (
        <ul className="space-y-3">
          {zones.map((zone) => (
            <ZoneText key={zone.kind + zone.name} zone={zone} messages={messages} />
          ))}
        </ul>
      )}
      {others && <p>{fill(text.outOfSeason, { zones: others })}</p>}
      <p>
        <ExternalLink href={mapUrl} messages={messages}>
          {text.map}
        </ExternalLink>
      </p>
      <div className="text-rock-500">
        {!hasLine && <p>{messages.closures.waypointsOnly}</p>}
        <p>
          {fill(text.asOf, { time: formatAsOf(asOf, messages.intlLocale) })}{" "}
          {fill(text.missing, { cantons: MISSING_CANTONS.join(", ") })}
        </p>
      </div>
    </div>
  );
}
