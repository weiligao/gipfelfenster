import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";

/** How a passkey ceremony ended, for the message the page shows. */
export type PasskeyResult = "ok" | "canceled" | "exists" | "tooMany" | "failed";

async function post(path: string, body?: unknown): Promise<Response> {
  return fetch(path, {
    method: "POST",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function errorResult(err: unknown): PasskeyResult {
  if (err instanceof Error && err.name === "NotAllowedError") {
    return "canceled"; // The visitor closed the dialog, or it timed out.
  }
  if (err instanceof Error && err.name === "InvalidStateError") {
    return "exists"; // This device already has a passkey for the account.
  }
  return "failed";
}

/**
 * One passkey ceremony: fetch options, let the browser create or use a passkey, and
 * send the result back to be verified.
 */
async function ceremony<Options, Response>(
  kind: "register" | "login",
  run: (optionsJSON: Options) => Promise<Response>,
): Promise<PasskeyResult> {
  try {
    const optionsRes = await post(`/api/auth/passkey/${kind}/options`);
    if (!optionsRes.ok) {
      return optionsRes.status === 429 ? "tooMany" : "failed";
    }
    const credential = await run((await optionsRes.json()) as Options);
    const verifyRes = await post(`/api/auth/passkey/${kind}/verify`, credential);
    if (!verifyRes.ok) {
      return verifyRes.status === 429 ? "tooMany" : "failed";
    }
    return "ok";
  } catch (err) {
    return errorResult(err);
  }
}

/** Sign in with a passkey this browser has for the site. */
export function signInWithPasskey(): Promise<PasskeyResult> {
  return ceremony<PublicKeyCredentialRequestOptionsJSON, unknown>("login", (optionsJSON) =>
    startAuthentication({ optionsJSON }),
  );
}

/** Create a passkey: a new account when signed out, or another passkey for the signed-in account. */
export function createPasskey(): Promise<PasskeyResult> {
  return ceremony<PublicKeyCredentialCreationOptionsJSON, unknown>("register", (optionsJSON) =>
    startRegistration({ optionsJSON }),
  );
}
