import { formatMeters } from "@/lib/format";
import type { Messages } from "@/lib/i18n";
import type { Variant } from "@/lib/tours/summary";
import { RatingNote } from "./RatingNote";
import { dayValues } from "./TourDetails";

/** A variant's values below its name, where there is no room for columns: in the same order, the ratings as icons with their notes. */
export function VariantValues({
  route,
  withTravel,
  withWeather,
  messages,
  className,
}: {
  route: Variant;
  withTravel: boolean;
  withWeather: boolean;
  messages: Messages;
  className: string;
}) {
  const text = messages.tour;
  const { travelTime, ratings } = dayValues(route, withWeather, messages);
  const meters = (label: string, value: Variant["ascentM"]) =>
    value && `${label} ${formatMeters(value.value, messages.intlLocale)}`;
  const facts = [
    route.grade?.value,
    meters(text.ascent, route.ascentM),
    meters(text.descent, route.descentM),
    withTravel && travelTime && `${text.travel} ${travelTime}`,
  ].filter(Boolean);
  return (
    <div className={className}>
      <p>{facts.join(" · ")}</p>
      <div className="flex flex-wrap gap-x-4">
        {ratings.map(({ key, label, rated, missing }) => (
          <div key={key} className="flex min-h-6 items-center gap-1">
            {label}{" "}
            <RatingNote
              id={`variant-${key}-${route.id}-below`}
              label={label}
              rated={rated}
              missing={missing}
              messages={messages}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
