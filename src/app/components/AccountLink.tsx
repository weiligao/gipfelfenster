"use client";

import Link from "next/link";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { useAccount } from "./useAccount";

/**
 * "Anmelden" or "Konto" in the header band. Invisible until the browser knows whether it is
 * signed in, so neither the label nor the lines beside it change on load.
 */
export function AccountLink({ messages }: { messages: Messages }) {
  const { status } = useAccount();
  const isSignedIn = status === "signedIn";
  return (
    <Link
      href={localePath(messages.locale, isSignedIn ? "/account" : "/login")}
      className={`inline-flex min-h-6 shrink-0 items-center rounded text-sm font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-white ${status === "loading" ? "invisible" : ""}`}
    >
      {isSignedIn ? messages.header.account : messages.header.signIn}
    </Link>
  );
}
