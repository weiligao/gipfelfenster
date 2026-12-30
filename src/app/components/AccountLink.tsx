"use client";

import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { StarIcon } from "./FavoriteButton";
import { useAccount } from "./useAccount";

const LINK_CLASS =
  "inline-flex min-h-6 items-center rounded px-2 py-1 text-sm font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-white";

function PersonIcon({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="currentColor">
      <circle cx="12" cy="8" r="4.25" />
      <path d="M4 20.5c0-4 3.6-6.25 8-6.25s8 2.25 8 6.25z" />
    </svg>
  );
}

/**
 * "Anmelden", or "Favoriten" and "Konto", in the header band. Invisible until the browser knows whether it is
 * signed in, so the label doesn't change on load. Signed in, phones show only icons, as there is no room for
 * both words beside the name.
 */
export function AccountLink({ messages }: { messages: Messages }) {
  const { status } = useAccount();
  const isSignedIn = status === "signedIn";
  return (
    <div className={`flex shrink-0 items-center sm:gap-x-2 ${status === "loading" ? "invisible" : ""}`}>
      {isSignedIn && (
        <Link href={localePath(messages.locale, "/favorites")} prefetch={false} className={LINK_CLASS}>
          <StarIcon isFilled className="size-5 sm:hidden" />
          <span className="max-sm:sr-only">{messages.favorites.title}</span>
        </Link>
      )}
      <Link href={localePath(messages.locale, isSignedIn ? "/account" : "/login")} className={LINK_CLASS}>
        {isSignedIn ? (
          <>
            <PersonIcon className="size-5 sm:hidden" />
            <span className="max-sm:sr-only">{messages.header.account}</span>
          </>
        ) : (
          messages.header.signIn
        )}
      </Link>
    </div>
  );
}
