"use client";

import { useRouter } from "next/navigation";
import { MAX_MARKS } from "@/lib/favorites";
import { fill, type Messages } from "@/lib/i18n";
import { closeNotice, undoNotice, useNotice } from "./useMarks";

function Undo({ messages }: { messages: Messages }) {
  const router = useRouter();
  const undo = async () => {
    await undoNotice(() => undefined);
    router.refresh();
  };
  return (
    <button
      type="button"
      onClick={() => void undo()}
      className="min-h-8 shrink-0 cursor-pointer rounded px-2 font-medium underline hover:bg-glacier-100"
    >
      {messages.hidden.undo}
    </button>
  );
}

/** What hiding a tour or removing a favorite did, or why a mark wasn't saved, at the bottom of the window. A live region: it doesn't take the focus. */
export function MarkNotice({ messages }: { messages: Messages }) {
  const notice = useNotice();
  const textOf = (shown: NonNullable<typeof notice>) => {
    if (shown.kind === "hidden") {
      return fill(shown.before === "favorites" ? messages.hidden.doneFavorite : messages.hidden.done, {
        title: shown.tour.title,
      });
    }
    if (shown.kind === "removed") {
      return fill(messages.favorites.removed, { title: shown.tour.title });
    }
    const text = messages[shown.mark];
    return shown.kind === "full" ? fill(text.full, { count: MAX_MARKS[shown.mark] }) : text.saveFailed;
  };
  return (
    <div role="status">
      {notice && (
        <div className="fixed inset-x-4 bottom-4 z-40 mx-auto flex max-w-md items-start gap-2 rounded-md border border-glacier-200 bg-glacier-50 px-3 py-2 text-sm text-glacier-900 shadow-lg">
          <p className="min-w-0 flex-1 py-1">{textOf(notice)}</p>
          {(notice.kind === "hidden" || notice.kind === "removed") && <Undo messages={messages} />}
          <button
            type="button"
            aria-label={messages.common.close}
            onClick={closeNotice}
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
