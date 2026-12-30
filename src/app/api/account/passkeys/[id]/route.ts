import { guardAuthRequest, json, removeResponse } from "@/server/auth/http";
import { getSessionUser } from "@/server/auth/session";
import { removePasskey } from "@/server/auth/users";

/**
 * DELETE /api/account/passkeys/:id
 *
 * Removes one of the signed-in account's passkeys. The last sign-in method can't be
 * removed (delete the account instead).
 *
 * @success 200 - { ok: true }
 * @error 401 - Not signed in
 * @error 403 - Not sent from this site
 * @error 404 - No such passkey on this account
 * @error 409 - It is the account's last sign-in method
 * @error 429 - Rate limit exceeded
 */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await guardAuthRequest(request);
  if (blocked) {
    return blocked;
  }
  const userId = await getSessionUser(request);
  if (!userId) {
    return json({ error: "Not signed in" }, 401);
  }
  return removeResponse(await removePasskey(userId, (await params).id));
}
