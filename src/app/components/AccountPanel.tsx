"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fill, type Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { dangerButton, errorBox, noteBox, primaryButton, secondaryButton } from "./auth-styles";
import { HiddenTours } from "./HiddenTours";
import { createPasskey } from "./passkeyFlow";
import { deleteAccount, reloadAccount, signOut, useAccount } from "./useAccount";
import { useJson } from "./useJson";
import { UNKNOWN_LANGUAGE } from "@/lib/tours/titles";

type Message = { kind: "ok" | "error"; text: string } | null;

/**
 * The account page's content: passkeys, the Google link, the hidden tours, signing out and deleting the account. Signed out, it sends the visitor to the sign-in page.
 */
export function AccountPanel({ messages: m }: { messages: Messages }) {
  const { locale } = m;
  const router = useRouter();
  const account = useAccount();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const hidden = useJson<{ tours: { id: number; title: string }[] }>(
    account.status === "signedIn" ? "/api/hidden" : null,
  );

  useEffect(() => {
    if (account.status === "signedOut") {
      router.replace(`${localePath(locale, "/login")}?next=${encodeURIComponent(localePath(locale, "/account"))}`);
    }
  }, [account.status, locale, router]);

  if (account.status !== "signedIn") {
    return (
      <p role="status" className="text-sm text-rock-600">
        {m.account.loading}
      </p>
    );
  }

  const formatDate = (time: number) =>
    new Intl.DateTimeFormat(m.intlLocale, { dateStyle: "long", timeZone: "Europe/Zurich" }).format(time);

  async function act(action: () => Promise<Message>) {
    setBusy(true);
    setMessage(null);
    const result = await action().catch((): Message => ({ kind: "error", text: m.account.failed }));
    await reloadAccount();
    setMessage(result);
    setBusy(false);
  }

  const methods = account.passkeys.length + (account.google ? 1 : 0);
  const removeMethod = (path: string, done: string) =>
    act(async () => {
      const res = await fetch(path, { method: "DELETE" });
      if (res.status === 409) {
        return { kind: "error", text: m.account.lastMethod };
      }
      return res.ok ? { kind: "ok", text: done } : { kind: "error", text: m.account.failed };
    });

  const addPasskey = () =>
    act(async () => {
      const result = await createPasskey();
      const texts = {
        ok: m.account.passkeyAdded,
        exists: m.account.passkeyExists,
        canceled: m.auth.canceled,
        tooMany: m.auth.tooMany,
        failed: m.account.failed,
      };
      return { kind: result === "ok" ? "ok" : "error", text: texts[result] };
    });

  async function leave(action: () => Promise<boolean>) {
    setBusy(true);
    if (!(await action())) {
      setMessage({ kind: "error", text: m.account.failed });
      setBusy(false);
      return;
    }
    window.location.assign(localePath(locale, "/"));
  }

  return (
    <div className="space-y-8">
      <div aria-live="polite">
        {message && (
          <p
            role={message.kind === "error" ? "alert" : "status"}
            className={message.kind === "error" ? errorBox : noteBox}
          >
            {message.text}
          </p>
        )}
      </div>

      <section aria-labelledby="passkeys-heading" className="space-y-3">
        <h2 id="passkeys-heading" className="text-base font-semibold text-rock-900">
          {m.account.passkeysHeading}
        </h2>
        {account.passkeys.length === 0 && <p className="text-sm text-rock-700">{m.account.noPasskeys}</p>}
        <ul className="divide-y divide-rock-200 rounded-md border border-rock-200 bg-surface empty:hidden">
          {account.passkeys.map((passkey) => {
            const date = formatDate(passkey.created);
            return (
              <li key={passkey.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-rock-800">
                {fill(m.account.passkey, { date })}
                {methods > 1 && (
                  <button
                    type="button"
                    className={secondaryButton}
                    disabled={busy}
                    aria-label={fill(m.account.removePasskey, { date })}
                    onClick={() =>
                      void removeMethod(
                        `/api/account/passkeys/${encodeURIComponent(passkey.id)}`,
                        m.account.passkeyRemoved,
                      )
                    }
                  >
                    {m.account.remove}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <div>
          <button type="button" className={primaryButton} disabled={busy} onClick={() => void addPasskey()}>
            {m.account.addPasskey}
          </button>
          <p className="mt-1 text-sm text-rock-600">{m.account.addPasskeyHint}</p>
        </div>
      </section>

      <section aria-labelledby="google-heading" className="space-y-3">
        <h2 id="google-heading" className="text-base font-semibold text-rock-900">
          Google
        </h2>
        <p className="text-sm text-rock-700">{account.google ? m.account.googleLinked : m.account.googleNotLinked}</p>
        {account.google && methods > 1 && (
          <button
            type="button"
            className={secondaryButton}
            disabled={busy}
            onClick={() => void removeMethod("/api/account/google", m.account.googleUnlinked)}
          >
            {m.account.unlinkGoogle}
          </button>
        )}
        {!account.google && (
          <a
            href={`/api/auth/google?next=${encodeURIComponent(localePath(locale, "/account"))}`}
            className={secondaryButton}
          >
            {m.account.linkGoogle}
          </a>
        )}
      </section>

      {hidden && (
        <HiddenTours
          isSection
          tours={hidden.data?.tours.map((tour) => ({ ...tour, lang: UNKNOWN_LANGUAGE })) ?? null}
          messages={m}
        />
      )}

      <section>
        <button type="button" className={secondaryButton} disabled={busy} onClick={() => void leave(signOut)}>
          {m.account.signOut}
        </button>
      </section>

      <section aria-labelledby="delete-heading" className="space-y-3 border-t border-rock-200 pt-6">
        <h2 id="delete-heading" className="text-base font-semibold text-rock-900">
          {m.account.deleteHeading}
        </h2>
        <p className="text-sm text-rock-700">{m.account.deleteText}</p>
        {confirmDelete ? (
          <div className="space-y-3">
            <p className="text-sm font-medium text-rock-900">{m.account.deleteConfirm}</p>
            <div className="flex flex-wrap gap-3">
              <button type="button" className={dangerButton} disabled={busy} onClick={() => void leave(deleteAccount)}>
                {m.account.deleteConfirmButton}
              </button>
              <button type="button" className={secondaryButton} disabled={busy} onClick={() => setConfirmDelete(false)}>
                {m.account.cancel}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={dangerButton} onClick={() => setConfirmDelete(true)}>
            {m.account.deleteButton}
          </button>
        )}
      </section>
    </div>
  );
}
