import { clearCookie, guardAuthRequest, guardSessionRead, json } from "@/server/auth/http";
import { getSessionUser, SESSION_COOKIE } from "@/server/auth/session";
import { deleteUser, getAccount } from "@/server/auth/users";

/**
 * GET /api/account
 *
 * Whether this browser is signed in, and if so the account's sign-in methods. Called
 * by every page (the header's sign-in link). Without a session cookie it doesn't touch
 * Redis and isn't rate limited; with one, it is.
 *
 * @success 200 - { signedIn: false } | { signedIn: true, passkeys: { id, created }[], google: boolean }
 * @error 429 - Rate limit exceeded (the browser then shows the visitor as signed out)
 */
export async function GET(request: Request) {
  const blocked = await guardSessionRead(request);
  if (blocked) {
    return blocked;
  }
  const userId = await getSessionUser(request);
  const account = userId ? await getAccount(userId) : null;
  return account ? json({ signedIn: true, ...account }) : json({ signedIn: false });
}

/**
 * DELETE /api/account
 *
 * Deletes the signed-in account with everything stored for it, and signs out on
 * every device.
 *
 * @success 200 - { ok: true }
 * @error 401 - Not signed in
 * @error 403 - Not sent from this site
 * @error 429 - Rate limit exceeded
 */
export async function DELETE(request: Request) {
  const blocked = await guardAuthRequest(request);
  if (blocked) {
    return blocked;
  }
  const userId = await getSessionUser(request);
  if (!userId) {
    return json({ error: "Not signed in" }, 401);
  }
  await deleteUser(userId);
  return clearCookie(json({ ok: true }), SESSION_COOKIE);
}
