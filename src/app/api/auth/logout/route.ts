import { clearCookie, guardAuthRequest, json } from "@/server/auth/http";
import { destroySession, SESSION_COOKIE } from "@/server/auth/session";

/**
 * POST /api/auth/logout
 *
 * Signs out on this browser: ends the session and removes its cookie.
 *
 * @success 200 - { ok: true }
 * @error 403 - Not sent from this site
 * @error 429 - Rate limit exceeded
 */
export async function POST(request: Request) {
  const blocked = await guardAuthRequest(request);
  if (blocked) {
    return blocked;
  }
  await destroySession(request);
  return clearCookie(json({ ok: true }), SESSION_COOKIE);
}
