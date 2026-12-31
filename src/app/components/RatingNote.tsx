"use client";

import type { ComponentProps } from "react";
import type { Messages } from "@/lib/i18n";
import { ClimbValue } from "./ClimbValue";
import { MissingValue } from "./MissingValue";
import { Tooltip } from "./Tooltip";
import { RatingValue } from "./WeatherDetails";
import { RatingIcon } from "./WeatherIcons";

interface Props {
  id: string;
  label: string;
  rated: ComponentProps<typeof RatingValue>["rated"];
  /** What stands instead of a rating where nothing is rated; `missing` is then its note. */
  shown: string | null;
  missing: string;
  align?: "start" | "end";
  messages: Messages;
}

/** Instead of a rating: the value shown for it, or the gray icon. */
function Unrated({ id, label, shown, missing, align, messages }: Omit<Props, "rated">) {
  return shown === null ? (
    <MissingValue id={id} label={label} reason={missing} align={align} messages={messages} />
  ) : (
    <ClimbValue
      id={id}
      label={label}
      value={<span className="whitespace-nowrap">{shown}</span>}
      note={missing}
      align={align}
      messages={messages}
    />
  );
}

/** A rating as its icon alone, for a column: it opens a note with every reason for it, or with why it is missing. */
export function RatingNote({ id, label, rated, shown, missing, align, messages }: Props) {
  if (!rated) {
    return <Unrated id={id} label={label} shown={shown} missing={missing} align={align} messages={messages} />;
  }
  return (
    <Tooltip
      id={id}
      look="icon"
      label={label}
      align={align}
      closeLabel={messages.common.close}
      trigger={<RatingIcon rating={rated.rating} label={messages.tour.ratings[rated.rating]} />}
    >
      <RatingValue rated={rated} missing={missing} messages={messages} />
    </Tooltip>
  );
}

/** A rating as its icon and word, for a tour's page. The word opens the note; without a reason there is none to open. */
export function RatingWithNote({ id, label, rated, shown, missing, messages }: Omit<Props, "align">) {
  if (!rated) {
    return <Unrated id={id} label={label} shown={shown} missing={missing} align="start" messages={messages} />;
  }
  if (rated.reasons.length === 0) {
    return <RatingValue rated={rated} missing={missing} messages={messages} />;
  }
  return (
    <Tooltip
      id={id}
      look="value"
      label={label}
      align="start"
      closeLabel={messages.common.close}
      trigger={
        <>
          <RatingIcon rating={rated.rating} />
          <span>{messages.tour.ratings[rated.rating]}</span>
        </>
      }
    >
      <RatingValue rated={rated} missing={missing} messages={messages} />
    </Tooltip>
  );
}
