"use client";

import Link from "next/link";
import { useState } from "react";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { StarIcon } from "./FavoriteButton";
import { HeaderMenu, MENU_ENTRY } from "./HeaderMenu";
import { LinkProgress, LoadingBar } from "./LoadingBar";
import { signOut, useAccount } from "./useAccount";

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

function AccountMenu({ messages }: { messages: Messages }) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const { locale } = messages;
  const leave = async () => {
    setState("busy");
    if (await signOut()) {
      window.location.assign(localePath(locale, "/"));
    } else {
      setState("failed");
    }
  };
  return (
    <HeaderMenu
      label={
        <>
          <PersonIcon className="size-5 sm:hidden" />
          <span className="max-sm:sr-only">{messages.header.account}</span>
        </>
      }
    >
      <li>
        <Link href={localePath(locale, "/hidden")} prefetch={false} className={MENU_ENTRY}>
          {messages.hidden.heading}
          <LinkProgress />
        </Link>
      </li>
      <li>
        <Link href={localePath(locale, "/account")} className={MENU_ENTRY}>
          {messages.header.account}
          <LinkProgress />
        </Link>
      </li>
      <li>
        <button
          type="button"
          disabled={state === "busy"}
          onClick={() => void leave()}
          className={`${MENU_ENTRY} cursor-pointer`}
        >
          {messages.account.signOut}
        </button>
        {state === "busy" && <LoadingBar />}
        {state === "failed" && (
          <p role="alert" className="px-3 py-1.5">
            {messages.account.failed}
          </p>
        )}
      </li>
    </HeaderMenu>
  );
}

/**
 * "Anmelden", or "Favoriten" and the menu "Konto", in the header band. Invisible until the browser knows whether it is
 * signed in, so the label doesn't change on load. Signed in, phones show only icons, as there is no room for
 * both words beside the name.
 */
export function AccountLink({ messages }: { messages: Messages }) {
  const { status } = useAccount();
  return (
    <div className={`flex shrink-0 items-center sm:gap-x-2 ${status === "loading" ? "invisible" : ""}`}>
      {status === "signedIn" ? (
        <>
          <Link href={localePath(messages.locale, "/favorites")} prefetch={false} className={LINK_CLASS}>
            <StarIcon isFilled className="size-5 sm:hidden" />
            <span className="max-sm:sr-only">{messages.favorites.title}</span>
            <LinkProgress />
          </Link>
          <AccountMenu messages={messages} />
        </>
      ) : (
        <Link href={localePath(messages.locale, "/login")} className={LINK_CLASS}>
          {messages.header.signIn}
          <LinkProgress />
        </Link>
      )}
    </div>
  );
}
