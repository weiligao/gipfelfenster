"use client";

import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { useAccount } from "./useAccount";

const LINK_CLASS =
  "inline-flex min-h-6 items-center rounded text-sm font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-white";

/**
 * "Anmelden", or "Favoriten" and "Konto", in the header band. Invisible until the browser knows whether it is
 * signed in, so neither the label nor the lines beside it change on load.
 */
export function AccountLink({ messages }: { messages: Messages }) {
  const { status } = useAccount();
  const isSignedIn = status === "signedIn";
  return (
    <div className={`flex shrink-0 gap-4 ${status === "loading" ? "invisible" : ""}`}>
      {isSignedIn && (
        <Link href={localePath(messages.locale, "/favorites")} prefetch={false} className={LINK_CLASS}>
          {messages.favorites.title}
        </Link>
      )}
      <Link href={localePath(messages.locale, isSignedIn ? "/account" : "/login")} className={LINK_CLASS}>
        {isSignedIn ? messages.header.account : messages.header.signIn}
      </Link>
    </div>
  );
}
