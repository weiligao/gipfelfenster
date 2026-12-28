import type { Messages } from "@/lib/i18n";
import { Tooltip } from "./Tooltip";
import { MissingIcon } from "./WeatherIcons";

/** Instead of a missing value: the gray icon, which opens a note on why it is missing. */
export function MissingValue({
  id,
  label,
  reason,
  align,
  messages,
}: {
  id: string;
  label: string;
  reason: string;
  align?: "start" | "end";
  messages: Messages;
}) {
  return (
    <Tooltip
      id={id}
      look="icon"
      label={label}
      align={align}
      closeLabel={messages.common.close}
      trigger={<MissingIcon label={messages.tour.missing} />}
    >
      {reason}
    </Tooltip>
  );
}
