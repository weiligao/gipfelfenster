import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locales";
import { Tooltip } from "../Tooltip";
import { CALCULATIONS_PATH } from "../WeatherDetails";

/** A filter's title with a short note on what it measures, and a link to the details. */
export function NoteTitle({
  id,
  title,
  note,
  messages,
}: {
  id: string;
  title: string;
  note: string;
  messages: Messages;
}) {
  return (
    <Tooltip id={id} label={title} closeLabel={messages.common.close} align="start" trigger={title}>
      <p>{note}</p>
      <p className="mt-1">
        <Link
          href={localePath(messages.locale, CALCULATIONS_PATH)}
          className="text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
        >
          {messages.filters.moreInfo}
        </Link>
      </p>
    </Tooltip>
  );
}
