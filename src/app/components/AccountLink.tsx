"use client";

import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { StarIcon } from "./FavoriteButton";
import { useAccount } from "./useAccount";

const LINK_CLASS =
  "inline-flex min-h-6 items-center rounded px-2 py-1 text-sm font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-white";

/**
 * "Anmelden", or "Favoriten" and "Konto", in the header band. Invisible until the browser knows whether it is
 * signed in, so the label doesn't change on load.
 */
export function AccountLink({ messages }: { messages: Messages }) {
  const { status } = useAccount();
  const isSignedIn = status === "signedIn";
  return (
    <div className={`flex shrink-0 items-center sm:gap-x-2 ${status === "loading" ? "invisible" : ""}`}>
      {isSignedIn && (
        <Link href={localePath(messages.locale, "/favorites")} prefetch={false} className={LINK_CLASS}>
          {/* On phones only the star, as there is no room for the word beside the name. */}
          <StarIcon isFilled className="size-5 sm:hidden" />
          <span className="max-sm:sr-only">{messages.favorites.title}</span>
        </Link>
      )}
      <Link href={localePath(messages.locale, isSignedIn ? "/account" : "/login")} className={LINK_CLASS}>
        {isSignedIn ? messages.header.account : messages.header.signIn}
      </Link>
    </div>
  );
}
