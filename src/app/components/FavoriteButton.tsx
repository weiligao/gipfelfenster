"use client";

import { fill, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { toggleMark, useMarks, type MarkedTour } from "./useMarks";

export function StarIcon({ isFilled, className }: { isFilled: boolean; className: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill={isFilled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinejoin="round"
    >
      <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
    </svg>
  );
}

/** The look of a mark's button, alone or beside the framed ones at the top of a tour's page. */
export const plainMark = "size-8 rounded hover:bg-rock-100";
export const framedMark = "size-11 rounded-md border border-rock-300 bg-surface hover:bg-rock-100 sm:size-9";

/**
 * Star that marks the tour as a favorite or removes the mark. A toggle button: its name stays, `aria-pressed` tells which.
 * Signed out, it leads to signing in, which then saves the favorite and comes back.
 */
export function FavoriteButton({
  tour,
  isFramed = false,
  onClick = (signIn) => void toggleMark("favorites", tour, signIn),
  messages,
}: {
  tour: MarkedTour;
  /** Like the buttons it stands beside at the top of a tour's page. */
  isFramed?: boolean;
  /** Instead of marking or unmarking it. */
  onClick?: (signIn: () => void) => void;
  messages: Messages;
}) {
  const isFavorite = useMarks().get(tour.id) === "favorites";
  const signIn = () => {
    const next = `${window.location.pathname}${window.location.search}`;
    const params = new URLSearchParams({ next, favorite: String(tour.id) });
    const login = `${localePath(messages.locale, "/login")}?${params}`;
    // Loaded anew, as the way back from there is: it reads the account again.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(login);
  };
  return (
    <button
      type="button"
      aria-pressed={isFavorite}
      aria-label={fill(messages.favorites.toggle, { title: tour.title })}
      title={messages.favorites.label}
      onClick={() => onClick(signIn)}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center ${isFramed ? framedMark : plainMark} ${
        isFavorite ? "text-glacier-600" : "text-rock-500 hover:text-rock-700"
      }`}
    >
      <StarIcon isFilled={isFavorite} className="size-5" />
    </button>
  );
}
