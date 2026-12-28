import { fill, type Messages } from "@/lib/i18n";
import type { TourSummary } from "@/lib/tours/summary";

/** Downloads a tour's route for a map app or watch, or says that its source has none. */
export function GpxLink({
  tour: { id, site, hasLine },
  messages,
}: {
  tour: Pick<TourSummary, "id" | "site" | "hasLine">;
  messages: Messages;
}) {
  const text = messages.tourPage;
  if (!hasLine) {
    return (
      <p className="inline-flex min-h-8 items-center rounded-md bg-rock-100 px-2.5 py-1 text-sm text-rock-800">
        {fill(text.noRoute, { site })}
      </p>
    );
  }
  return (
    <a
      href={`/api/tours/${id}/gpx`}
      download
      className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-rock-300 bg-surface px-2.5 py-1 text-sm text-rock-700 hover:bg-rock-100"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-4 w-4 shrink-0"
      >
        <path d="M12 3v12m-4-4 4 4 4-4M4 20h16" />
      </svg>
      {text.gpx}
    </a>
  );
}
