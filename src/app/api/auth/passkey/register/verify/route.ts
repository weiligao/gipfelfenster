import { clearCookie, guardAuthRequest, json, withSession } from "@/server/auth/http";
import { CHALLENGE_COOKIE, verifyRegistration } from "@/server/auth/passkeys";
import { getSessionUser } from "@/server/auth/session";
import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import type { NextRequest } from "next/server";

/**
 * POST /api/auth/passkey/register/verify
 *
 * Body: the browser's RegistrationResponseJSON. Stores the new passkey. Signed out,
 * this creates the account and signs it in on this browser.
 *
 * @success 200 - { ok: true }
 * @error 400 - The passkey didn't verify (wrong or expired challenge, bad response)
 * @error 403 - Not sent from this site
 * @error 429 - Rate limit exceeded
 */
export async function POST(request: NextRequest) {
  const blocked = await guardAuthRequest(request);
  if (blocked) {
    return blocked;
  }
  const body = (await request.json().catch(() => null)) as RegistrationResponseJSON | null;
  const signedInUser = await getSessionUser(request);
  const userId = body
    ? await verifyRegistration(request, request.cookies.get(CHALLENGE_COOKIE)?.value, body, signedInUser)
    : null;
  if (!userId) {
    return json({ error: "not_verified" }, 400);
  }
  const response = json({ ok: true });
  clearCookie(response, CHALLENGE_COOKIE);
  return signedInUser ? response : withSession(response, userId);
}
