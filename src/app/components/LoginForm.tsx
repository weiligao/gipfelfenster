"use client";

import { browserSupportsWebAuthn } from "@simplewebauthn/browser";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { tourIdFrom } from "@/lib/favorites";
import { safeNextPath } from "@/lib/next-path";
import { errorBox, noteBox, primaryButton, secondaryButton } from "./auth-styles";
import { createPasskey, signInWithPasskey, type PasskeyResult } from "./passkeyFlow";
import { reloadAccount, useAccount } from "./useAccount";
import { putFavorite } from "./useFavorites";

const noSubscribe = () => () => {};

/**
 * The sign-in choices: an existing passkey, a new account with one, or Google, whose errors come back as `?error=`.
 * After signing in, it marks the tour in `?favorite=`, whose star led here, and returns to `?next=` (a path on this site).
 */
export function LoginForm({ messages: m }: { messages: Messages }) {
  const { locale } = m;
  const params = useSearchParams();
  const account = useAccount();
  const next = safeNextPath(params.get("next"), localePath(locale, "/"));
  const favorite = tourIdFrom(params.get("favorite"));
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
  // The last attempt with a passkey, else what Google's callback reports.
  const googleError = params.get("error");
  const googleText = googleError === "google_in_use" ? m.auth.googleInUse : m.auth.googleFailed;
  const passkeyText = result && result !== "ok" ? errorTexts[result] : null;
  const errorText = passkeyText ?? (googleError && !busy ? googleText : null);

  async function run(action: () => Promise<PasskeyResult>) {
    setBusy(true);
    setResult(null);
    const outcome = await action();
    if (outcome === "ok") {
      if (favorite !== null) {
        // Should it fail, the star back on the page is empty and can be clicked again.
        await putFavorite(favorite);
      }
      await reloadAccount();
      window.location.assign(next);
      return;
    }
    setResult(outcome);
    setBusy(false);
  }

  if (account.status === "signedIn") {
    return (
      <div className="space-y-6">
        {/* Linking Google from the account page failed. */}
        {errorText && (
          <p role="alert" className={errorBox}>
            {errorText}
          </p>
        )}
        <div className={noteBox}>
          <p>{m.auth.signedIn}</p>
          <Link href={localePath(locale, "/account")} className="mt-2 inline-block font-medium underline">
            {m.auth.toAccount}
          </Link>
        </div>
      </div>
    );
  }

  const google = new URLSearchParams({ next, ...(favorite !== null && { favorite: String(favorite) }) });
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

      <div className="flex items-center gap-3 text-sm text-rock-600" aria-hidden="true">
        <span className="h-px flex-1 bg-rock-200" />
        {m.auth.or}
        <span className="h-px flex-1 bg-rock-200" />
      </div>

      <section className="space-y-2">
        {/* Not <Link>: the route leaves the site. */}
        <a href={`/api/auth/google?${google}`} className={`${secondaryButton} w-full sm:w-auto`}>
          {m.auth.google}
        </a>
        <p className="text-sm text-rock-600">{m.auth.googleHint}</p>
      </section>
    </div>
  );
}
