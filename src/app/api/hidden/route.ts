import { guardSessionRead, json } from "@/server/auth/http";
import { getSessionUser } from "@/server/auth/session";
import { hiddenTours } from "@/server/favorites";

/**
 * GET /api/hidden
 *
 * The tours the signed-in account hides, for the account page.
 *
 * @success 200 - { tours: { id, title }[] }
 * @error 401 - Not signed in
 * @error 429 - Rate limit exceeded
 */
export async function GET(request: Request) {
  const blocked = await guardSessionRead(request);
  if (blocked) {
    return blocked;
  }
  const userId = await getSessionUser(request);
  return userId ? json({ tours: await hiddenTours(userId) }) : json({ error: "Not signed in" }, 401);
}
