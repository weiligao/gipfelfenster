"use client";

import { useRouter } from "next/navigation";
import { fill, type Messages } from "@/lib/i18n";
import { framedMark, plainMark } from "./FavoriteButton";
import { useAccount } from "./useAccount";
import { toggleMark, useMarks, type MarkedTour } from "./useMarks";

/**
 * Hides the tour from the list and the map, or shows it again. Only for who is signed in,
 * so that the list stays simple for everyone else.
 */
export function HideButton({
  tour,
  isFramed = false,
  isLabeled = false,
  onClick,
  messages,
}: {
  tour: MarkedTour;
  /** Like the buttons it stands beside at the top of a tour's page. */
  isFramed?: boolean;
  /** With its word beside the icon. */
  isLabeled?: boolean;
  /** Called first, while its row is still there. */
  onClick?: () => void;
  messages: Messages;
}) {
  const router = useRouter();
  const isSignedIn = useAccount().status === "signedIn";
  const isHidden = useMarks().get(tour.id) === "hidden";
  if (!isSignedIn) {
    return null;
  }
  const toggle = async () => {
    onClick?.();
    // Signed out elsewhere meanwhile: the page without the account's marks.
    if (await toggleMark("hidden", tour, () => router.refresh())) {
      // The server pages and counts the list.
      router.refresh();
    }
  };
  const label = isHidden ? messages.hidden.showAgain : messages.hidden.label;
  let shape = isFramed ? framedMark : plainMark;
  if (isLabeled) {
    shape = "min-h-8 gap-1.5 rounded px-2 text-sm hover:bg-rock-100";
  }
  return (
    <button
      type="button"
      aria-label={fill(isHidden ? messages.hidden.showAgainNamed : messages.hidden.toggle, { title: tour.title })}
      title={isLabeled ? undefined : label}
      onClick={() => void toggle()}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center ${shape} ${
        isHidden ? "text-glacier-600" : "text-rock-500 hover:text-rock-700"
      }`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth={isHidden ? 2.5 : 1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M10.6 5.6A9.7 9.7 0 0 1 12 5.5c5 0 8.3 4 9.5 6.5a13 13 0 0 1-2.6 3.5M6.6 7.1A13.3 13.3 0 0 0 2.5 12c1.2 2.5 4.5 6.5 9.5 6.5 1.9 0 3.5-.6 4.9-1.4M10 10.1a2.8 2.8 0 0 0 3.9 3.9M4 4l16 16" />
      </svg>
      {isLabeled && label}
    </button>
  );
}
