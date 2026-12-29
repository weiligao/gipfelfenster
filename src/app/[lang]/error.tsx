"use client";

// Next exports the props it passes only from this internal path; typing them with it makes
// the type check fail if a later Next renames them.
import type { ErrorInfo } from "next/dist/client/components/error-boundary";
import { useMessages } from "@/app/components/LocaleProvider";
import { StatusPage } from "@/app/components/StatusPage";

/**
 * Shown when a page fails to render, for example when a cold instance can't reach the
 * database. Next logs the error on the server; the visitor gets a retry.
 */
export default function ErrorPage({ retry }: ErrorInfo) {
  const messages = useMessages();
  return (
    <StatusPage messages={messages} title={messages.serverError.title} text={messages.serverError.text}>
      <button
        type="button"
        onClick={retry}
        className="mt-6 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-strong"
      >
        {messages.serverError.retry}
      </button>
    </StatusPage>
  );
}
