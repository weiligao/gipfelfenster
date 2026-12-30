import { guardSessionRead, json } from "@/server/auth/http";
import { getSessionUser } from "@/server/auth/session";
import { getMarks } from "@/server/favorites";

/**
 * GET /api/favorites
 *
 * The signed-in account's favorites and the tours it hides, as our IDs of the tours.
 *
 * @success 200 - { favorites: number[], hidden: number[] }
 * @error 401 - Not signed in
 * @error 429 - Rate limit exceeded
 */
export async function GET(request: Request) {
  const blocked = await guardSessionRead(request);
  if (blocked) {
    return blocked;
  }
  const userId = await getSessionUser(request);
  return userId ? json(await getMarks(userId)) : json({ error: "Not signed in" }, 401);
}
