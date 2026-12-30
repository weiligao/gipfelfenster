import { guardAuthRequest, json, removeResponse } from "@/server/auth/http";
import { getSessionUser } from "@/server/auth/session";
import { unlinkGoogle } from "@/server/auth/users";

/**
 * DELETE /api/account/google
 *
 * Unlinks Google from the signed-in account. Refused when it is the last sign-in method.
 *
 * @success 200 - { ok: true }
 * @error 401 - Not signed in
 * @error 403 - Not sent from this site
 * @error 404 - Google isn't linked
 * @error 409 - It is the account's last sign-in method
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
  return removeResponse(await unlinkGoogle(userId));
}
