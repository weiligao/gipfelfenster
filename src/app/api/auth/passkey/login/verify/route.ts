import { clearCookie, guardAuthRequest, json, withSession } from "@/server/auth/http";
import { CHALLENGE_COOKIE, verifyAuthentication } from "@/server/auth/passkeys";
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import type { NextRequest } from "next/server";

/**
 * POST /api/auth/passkey/login/verify
 *
 * Body: the browser's AuthenticationResponseJSON. Signs the passkey's account in on
 * this browser.
 *
 * @success 200 - { ok: true }
 * @error 400 - The passkey didn't verify (unknown passkey, wrong or expired challenge)
 * @error 403 - Not sent from this site
 * @error 429 - Rate limit exceeded
 */
export async function POST(request: NextRequest) {
  const blocked = await guardAuthRequest(request);
  if (blocked) {
    return blocked;
  }
  const body = (await request.json().catch(() => null)) as AuthenticationResponseJSON | null;
  const userId = body ? await verifyAuthentication(request, request.cookies.get(CHALLENGE_COOKIE)?.value, body) : null;
  if (!userId) {
    return json({ error: "not_verified" }, 400);
  }
  const response = json({ ok: true });
  clearCookie(response, CHALLENGE_COOKIE);
  return withSession(response, userId);
}
