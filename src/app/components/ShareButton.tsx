"use client";

import { useState, useSyncExternalStore } from "react";
import { APP_URL } from "@/app/seo";
import type { Messages } from "@/lib/i18n";
import { ExternalLink } from "./ExternalLink";
import { Tooltip } from "./Tooltip";

const never = () => () => {};

const row = "flex min-h-8 w-full cursor-pointer items-center rounded px-2 py-1 text-left text-sm hover:bg-rock-100";

/**
 * Ways to pass on a link to `path` on this site: copy it, by e-mail, on WhatsApp or, where the browser can, with any
 * app of the device. Nothing is sent before one of them is chosen.
 */
export function ShareButton({ path, title, messages }: { path: string; title: string; messages: Messages }) {
  const text = messages.share;
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const origin = useSyncExternalStore(
    never,
    () => window.location.origin,
    () => APP_URL,
  );
  const canShare = useSyncExternalStore(
    never,
    () => "share" in navigator,
    () => false,
  );
  const url = new URL(path, origin).href;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      setTimeout(() => setState("idle"), 2000);
    } catch {
      // The browser refuses it, for example inside another app.
      setState("failed");
    }
  };
  return (
    <Tooltip
      id="share"
      look="button"
      align="start"
      label={text.title}
      closeLabel={messages.common.close}
      trigger={
        <>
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
            <path d="M12 15V3m-4 4 4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
          </svg>
          {text.title}
        </>
      }
    >
      <ul className="min-w-40">
        <li>
          <button type="button" onClick={() => void copy()} className={row}>
            {text.copy}
          </button>
        </li>
        <li>
          <a href={`mailto:?${mailQuery(title, url)}`} className={row}>
            {text.email}
          </a>
        </li>
        <li>
          <ExternalLink
            href={`https://wa.me/?text=${encodeURIComponent(`${title}\n${url}`)}`}
            messages={messages}
            className={row}
          >
            {text.whatsApp}
          </ExternalLink>
        </li>
        {canShare && (
          <li>
            {/* Rejects when the visitor closes the device's dialog without choosing. */}
            <button type="button" onClick={() => void navigator.share({ title, url }).catch(() => {})} className={row}>
              {text.otherApp}
            </button>
          </li>
        )}
      </ul>
      <p role="status" className="px-2 text-sm text-rock-600">
        {state === "copied" && text.copied}
        {state === "failed" && text.copyFailed}
      </p>
    </Tooltip>
  );
}

/** Mail programs read "+" as a plus, so not URLSearchParams. */
function mailQuery(title: string, url: string): string {
  return `subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${title}\n${url}`)}`;
}
