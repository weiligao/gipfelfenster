"use client";

import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { safeNextPath } from "@/lib/next-path";
import { errorBox, noteBox, primaryButton, secondaryButton } from "./auth-styles";
import { createPasskey, signInWithPasskey, type PasskeyResult } from "./passkeyFlow";
import { reloadAccount, useAccount } from "./useAccount";

const noSubscribe = () => () => {};

/**
 * The sign-in choices: an existing passkey, or a new account with one.
 * After signing in, it returns to `?next=` (a path on this site).
 */
export function LoginForm({ messages: m }: { messages: Messages }) {
  const { locale } = m;
  const params = useSearchParams();
  const account = useAccount();
  const next = safeNextPath(params.get("next"), localePath(locale, "/"));
  // Assume support until the browser says otherwise, so the server HTML shows the buttons.
  const supportsPasskeys = useSyncExternalStore(noSubscribe, browserSupportsWebAuthn, () => true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PasskeyResult | null>(null);

  const errorTexts = {
    canceled: m.auth.canceled,
    exists: m.auth.failed,
    tooMany: m.auth.tooMany,
    failed: m.auth.failed,
  };
  const errorText = result && result !== "ok" ? errorTexts[result] : null;

  async function run(action: () => Promise<PasskeyResult>) {
    setBusy(true);
    setResult(null);
    const outcome = await action();
    if (outcome === "ok") {
      await reloadAccount();
      window.location.assign(next);
      return;
    }
    setResult(outcome);
    setBusy(false);
  }

  if (account.status === "signedIn") {
    return (
      <div className={noteBox}>
        <p>{m.auth.signedIn}</p>
        <Link href={localePath(locale, "/account")} className="mt-2 inline-block font-medium underline">
          {m.auth.toAccount}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div role="alert" aria-live="assertive">
        {errorText && <p className={errorBox}>{errorText}</p>}
      </div>
      {busy && (
        <p role="status" className="text-sm text-rock-600">
          {m.auth.working}
        </p>
      )}

      {supportsPasskeys ? (
        <section className="space-y-3">
          <p className="text-sm text-rock-700">{m.auth.passkeyHint}</p>
          <button
            type="button"
            className={`${primaryButton} w-full sm:w-auto`}
            disabled={busy}
            onClick={() => void run(signInWithPasskey)}
          >
            {m.auth.passkeySignIn}
          </button>
          <p className="pt-2 text-sm text-rock-700">{m.auth.newHere}</p>
          <button
            type="button"
            className={`${secondaryButton} w-full sm:w-auto`}
            disabled={busy}
            onClick={() => void run(createPasskey)}
          >
            {m.auth.passkeyCreate}
          </button>
          <details className="text-sm text-rock-700">
            <summary className="cursor-pointer font-medium text-glacier-600 underline-offset-4 hover:underline">
              {m.auth.whatIsPasskey}
            </summary>
            <div className="mt-2 space-y-2">
              {m.auth.whatIsPasskeyText.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </div>
          </details>
        </section>
      ) : (
        <p className={noteBox}>{m.auth.noPasskeySupport}</p>
      )}
    </div>
  );
}
