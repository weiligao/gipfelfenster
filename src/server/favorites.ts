import "server-only";
import { unstable_rethrow } from "next/navigation";
import { MAX_FAVORITES } from "@/lib/favorites";
import { db, favoritesKey, USER_TTL_SECONDS } from "@/server/auth/users";
import { getSessionUser, hasSessionCookie } from "@/server/auth/session";
import { appDb } from "@/server/db/client";
import { checkRateLimit } from "@/server/rate-limit";
import { listedAs } from "@/server/search";
import { findFavorite } from "@/server/tours/load";

/**
 * Favorites of an account: a Redis hash by our ID of the tour, deleted with the account and expiring with it
 * (src/server/auth/users.ts). Each keeps its record at the source and its title, as a tour that is withdrawn and comes
 * back gets a new ID. A tour can become the same as another one after it was marked: it then counts as that one.
 */

/** The IDs as stored. The client turns those that look like numbers into numbers. */
async function storedIds(userId: string): Promise<number[]> {
  return (await db().hkeys(favoritesKey(userId))).map(Number);
}

/** The favorites, by the ID the tours are listed with now. */
export async function getFavorites(userId: string): Promise<number[]> {
  const ids = await storedIds(userId);
  if (ids.length === 0) {
    return [];
  }
  const listed = await listedAs();
  return [...new Set(ids.map(listed))];
}

/** Add a favorite; refused when the account already has MAX_FAVORITES. */
export async function addFavorite(userId: string, tourId: number): Promise<"added" | "too_many" | "not_found"> {
  const [favorite, current] = await Promise.all([findFavorite(appDb(), tourId), getFavorites(userId)]);
  if (!favorite) {
    return "not_found";
  }
  const { id, ...record } = favorite;
  if (current.includes(id)) {
    return "added";
  }
  if (current.length >= MAX_FAVORITES) {
    return "too_many";
  }
  const p = db().pipeline();
  p.hset(favoritesKey(userId), { [id]: record });
  p.expire(favoritesKey(userId), USER_TTL_SECONDS);
  await p.exec();
  return "added";
}

/** Remove a favorite, under every ID it was marked with. */
export async function removeFavorite(userId: string, tourId: number): Promise<void> {
  const [ids, listed] = await Promise.all([storedIds(userId), listedAs()]);
  const same = ids.filter((id) => listed(id) === listed(tourId));
  if (same.length > 0) {
    await db().hdel(favoritesKey(userId), ...same.map(String));
  }
}

const NONE: ReadonlySet<number> = new Set();

/**
 * The favorites of whoever sent the request, to list them first; null when they can't be read, as the list is shown
 * without them then. Without a session cookie this doesn't touch Redis.
 */
export async function visitorFavorites(request: Pick<Request, "headers">): Promise<ReadonlySet<number> | null> {
  if (!hasSessionCookie(request)) {
    return NONE;
  }
  try {
    // Any made-up cookie makes the server read Redis (`guardSessionRead`).
    if (!(await checkRateLimit(request, "search")).ok) {
      return null;
    }
    const userId = await getSessionUser(request);
    return userId ? new Set(await getFavorites(userId)) : NONE;
  } catch (err) {
    unstable_rethrow(err);
    // eslint-disable-next-line no-console -- otherwise nothing would tell why the favorites are missing.
    console.error("Reading the favorites failed", err);
    return null;
  }
}
