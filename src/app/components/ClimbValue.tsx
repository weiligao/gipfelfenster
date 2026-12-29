import type { ReactNode } from "react";
import { formatMeters } from "@/lib/format";
import { fill, type Messages } from "@/lib/i18n";
import type { TourSummary } from "@/lib/tours/summary";
import { Tooltip } from "./Tooltip";

/** From where a tour's ascent, or to where its descent, is counted; null when that is its start. */
export function climbNoteText(
  { climbNote, site }: Pick<TourSummary, "climbNote" | "site">,
  key: "ascent" | "descent",
  messages: Messages,
): string | null {
  if (!climbNote || (key === "descent" && !climbNote.value.withDescent)) {
    return null;
  }
  const { elevationM, name, withLift, start } = climbNote.value;
  const text = messages.tour.climbNote;
  const place = (at: { name: string | null; elevationM: number }) => {
    // The elevation stays on one line.
    const elevation = formatMeters(at.elevationM, messages.intlLocale).replaceAll(" ", "\u00a0");
    return at.name ? `${at.name} (${elevation})` : elevation;
  };
  const counted =
    elevationM === null
      ? fill(text.unknown[key], { start: place(start), source: site })
      : fill(text.from[key], { from: place({ name, elevationM }), start: place(start) });
  return withLift ? `${counted} ${fill(text.withLift, { source: site })}` : counted;
}

/** An ascent or descent; one counted from elsewhere than the start opens a note that says from where. */
export function ClimbValue({
  id,
  label,
  value,
  note,
  align,
  messages,
}: {
  id: string;
  label: string;
  value: ReactNode;
  note: string | null;
  align?: "start" | "end";
  messages: Messages;
}) {
  return note === null ? (
    value
  ) : (
    <Tooltip id={id} look="value" label={label} align={align} closeLabel={messages.common.close} trigger={value}>
      {note}
    </Tooltip>
  );
}
