import { guardAuthRequest, json } from "@/server/auth/http";
import { challengeCookie, registrationOptions } from "@/server/auth/passkeys";
import { getSessionUser } from "@/server/auth/session";

/**
 * POST /api/auth/passkey/register/options
 *
 * Starts creating a passkey: for a new account when signed out, or to add one to the
 * signed-in account. The challenge's ID goes into a short-lived cookie.
 *
 * @success 200 - PublicKeyCredentialCreationOptionsJSON
 * @error 403 - Not sent from this site
 * @error 429 - Rate limit exceeded
 */
export async function POST(request: Request) {
  const blocked = await guardAuthRequest(request);
  if (blocked) {
    return blocked;
  }
  const { options, challengeId } = await registrationOptions(request, await getSessionUser(request));
  const response = json(options);
  response.cookies.set(challengeCookie(challengeId));
  return response;
}
