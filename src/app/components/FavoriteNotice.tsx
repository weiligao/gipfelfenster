"use client";

import { MAX_FAVORITES } from "@/lib/favorites";
import { fill, type Messages } from "@/lib/i18n";
import { closeProblem, useFavoriteProblem } from "./useFavorites";

/** Why a star clicked didn't change anything, at the bottom of the window. A live region: it doesn't take the focus. */
export function FavoriteNotice({ messages }: { messages: Messages }) {
  const problem = useFavoriteProblem();
  const text = messages.favorites;
  return (
    <div role="status">
      {problem && (
        <div className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-md items-start gap-2 rounded-md border border-glacier-200 bg-glacier-50 px-3 py-2 text-sm text-glacier-900 shadow-lg">
          <p className="flex-1 py-1">
            {problem === "full" ? fill(text.full, { count: MAX_FAVORITES }) : text.saveFailed}
          </p>
          <button
            type="button"
            aria-label={messages.common.close}
            onClick={closeProblem}
            className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded hover:bg-glacier-100"
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" stroke="currentColor" strokeWidth="1.75">
              <path d="m3 3 10 10M13 3 3 13" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
