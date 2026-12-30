import { guardAuthRequest, json } from "@/server/auth/http";
import { authenticationOptions, challengeCookie } from "@/server/auth/passkeys";

/**
 * POST /api/auth/passkey/login/options
 *
 * Starts signing in with a passkey. The challenge's ID goes into a short-lived cookie.
 *
 * @success 200 - PublicKeyCredentialRequestOptionsJSON
 * @error 403 - Not sent from this site
 * @error 429 - Rate limit exceeded
 */
export async function POST(request: Request) {
  const blocked = await guardAuthRequest(request);
  if (blocked) {
    return blocked;
  }
  const { options, challengeId } = await authenticationOptions(request);
  const response = json(options);
  response.cookies.set(challengeCookie(challengeId));
  return response;
}
