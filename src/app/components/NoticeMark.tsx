"use client";

import type { Messages } from "@/lib/i18n";
import type { TourSummary } from "@/lib/tours/summary";
import { closureKey, closuresAsOf, ClosureText } from "./Closures";
import { firingAsOf, FiringText, zoneKey } from "./Firing";
import { NoticeIcon } from "./NoticeIcon";
import { Tooltip } from "./Tooltip";

/** Beside a tour's title: a sign each for the day's closures and firing, which open one note with both. Nothing without any. */
export function NoticeMark({
  id,
  tour: { closures, firing },
  messages,
}: {
  id: string;
  tour: Pick<TourSummary, "closures" | "firing">;
  messages: Messages;
}) {
  const isClosed = !!closures?.value.length;
  const hasFiring = !!firing?.value.firing.length;
  if (!isClosed && !hasFiring) {
    return null;
  }
  const oneKind = hasFiring ? messages.firing.heading : messages.closures.heading;
  const label = isClosed && hasFiring ? messages.firing.both : oneKind;
  return (
    // The no-break space keeps it on the line of the title's last word.
    <span className="whitespace-nowrap">
      {"\u00a0"}
      {/* Lowered by the space of the dotted line below the icon, so the icon itself is level with the title. */}
      <span className="relative top-0.5 inline-block align-top">
        <Tooltip
          id={id}
          look="icon"
          label={label}
          align="start"
          closeLabel={messages.common.close}
          trigger={
            <span className="flex gap-1">
              {isClosed && <NoticeIcon kind="closure" className="h-4 w-4" />}
              {hasFiring && <NoticeIcon kind="firing" className="h-4 w-4" />}
              <span className="sr-only">{label}</span>
            </span>
          }
        >
          <p className="font-semibold">{label}</p>
          {/* A tour can have several, each with a long text. */}
          <div className="mt-1 max-h-[60vh] space-y-2 overflow-y-auto">
            {isClosed && (
              <>
                {closures.value.map((closure) => (
                  <ClosureText key={closureKey(closure)} closure={closure} title="p" messages={messages} />
                ))}
                <p className="text-rock-500">{closuresAsOf(closures, messages)}</p>
              </>
            )}
            {hasFiring && (
              <>
                {firing.value.firing.map((zone) => (
                  <FiringText key={zoneKey(zone)} zone={zone} title="p" messages={messages} />
                ))}
                <p className="text-rock-500">{firingAsOf(firing, messages)}</p>
              </>
            )}
          </div>
        </Tooltip>
      </span>
    </span>
  );
}
