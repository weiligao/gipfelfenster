import { Fragment } from "react";
import { gradeIn } from "@/lib/grades";
import { formatMeters } from "@/lib/format";
import type { Messages } from "@/lib/i18n";
import type { Variant } from "@/lib/tours/summary";
import { climbNoteText, ClimbValue } from "./ClimbValue";
import { RatingNote } from "./RatingNote";
import { dayValues } from "./TourDetails";

/** A variant's values below its name, where there is no room for columns: in the same order, the ratings as icons with their notes. */
export function VariantValues({
  id,
  route,
  withTravel,
  withWeather,
  messages,
  className,
}: {
  /** Tells its notes from those of the same tour elsewhere on the page. */
  id: string;
  route: Variant;
  withTravel: boolean;
  withWeather: boolean;
  messages: Messages;
  className: string;
}) {
  const text = messages.tour;
  const { travelTime, ratings } = dayValues(route, withWeather, messages);
  const climb = (key: "ascent" | "descent", value: Variant["ascentM"]) =>
    value && (
      <>
        {text[key]}{" "}
        <ClimbValue
          id={`${id}-${key}-${route.id}-below`}
          label={text[key]}
          value={formatMeters(value.value, messages.intlLocale)}
          note={climbNoteText(route, key, messages)}
          align="start"
          messages={messages}
        />
      </>
    );
  const facts = [
    route.grade && gradeIn(messages, route.grade.value),
    climb("ascent", route.ascentM),
    climb("descent", route.descentM),
    withTravel && travelTime && `${text.travel} ${travelTime}`,
  ].filter(Boolean);
  return (
    <div className={className}>
      {/* Not a paragraph: a note is a block. */}
      <div>
        {facts.map((fact, i) => (
          <Fragment key={i}>
            {i > 0 && " · "}
            {fact}
          </Fragment>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4">
        {ratings.map(({ key, label, rated, shown, missing }) => (
          <div key={key} className="flex min-h-6 items-center gap-1">
            {label}{" "}
            <RatingNote
              id={`${id}-${key}-${route.id}-below`}
              label={label}
              rated={rated}
              shown={shown}
              missing={missing}
              messages={messages}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
