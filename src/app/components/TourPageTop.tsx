import type { ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import type { TourActivity } from "@/lib/tours/tour";
import { ActivityIcon } from "./ActivityIcon";
import { BackToTours } from "./BackToTours";
import { Disclaimer } from "./Disclaimer";
import { GpxLink } from "./GpxLink";
import { ShareButton } from "./ShareButton";
import { TitleText } from "./TitleText";
import type { ShownTitle } from "@/lib/tours/titles";

/**
 * The top of a tour's page and of a tour put together: the way back, the disclaimer, and the card with the title, its
 * type as an icon in front, the choice of day and station (`fields`) and the rest of the page. Sharing and the GPX file
 * are at the top right: beside the title, or on phones, where that needs the width, beside the way back.
 */
export function TourPageTop({
  back,
  activity,
  title,
  sharePath,
  gpxPath,
  fields,
  note,
  className,
  messages,
  children,
}: {
  /** The list, for who came by a link. */
  back: string;
  activity: TourActivity;
  /** A tour's, or the text of a tour put together. */
  title: string | ShownTitle;
  sharePath: string;
  /** Null when there is no route to download. */
  gpxPath: string | null;
  fields: ReactNode;
  note?: ReactNode;
  className: string;
  messages: Messages;
  children: ReactNode;
}) {
  const actions = (at: string) => (
    <div className={`relative flex shrink-0 gap-2 ${at}`}>
      <ShareButton path={sharePath} title={typeof title === "string" ? title : title.title} messages={messages} />
      {gpxPath && <GpxLink href={gpxPath} messages={messages} />}
    </div>
  );
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        <BackToTours fallback={back} messages={messages} />
        {actions("sm:hidden")}
      </div>
      {/* Before the ratings, as on the home page. */}
      <Disclaimer messages={messages} />
      <article className={`rounded-lg border border-rock-200 bg-surface px-4 py-5 sm:px-6 ${className}`}>
        <header className="space-y-3">
          <div className="flex items-start justify-between gap-6">
            {/* The icon is centered on the title, also on one of several lines. */}
            <div className="flex min-w-0 items-center gap-2.5">
              <ActivityIcon
                activity={activity}
                label={messages.filters.activities[activity]}
                className="size-6 text-rock-700 sm:size-7"
              />
              <h1 className="min-w-0 text-xl font-semibold text-rock-900 sm:text-2xl">
                {typeof title === "string" ? title : <TitleText of={title} messages={messages} />}
              </h1>
            </div>
            {actions("max-sm:hidden")}
          </div>
          {/* On phones the labels share a column, so the fields line up. */}
          <div className="grid grid-cols-[auto_minmax(0,24rem)] gap-x-3 gap-y-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-6">
            {fields}
          </div>
          {note}
        </header>
        {children}
      </article>
    </>
  );
}
