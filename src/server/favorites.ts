import "server-only";
import { unstable_rethrow } from "next/navigation";
import { MAX_MARKS, type Mark } from "@/lib/favorites";
import type { TourSource } from "@/lib/tours/sources";
import type { TourActivity } from "@/lib/tours/tour";
import { markKey } from "@/server/auth/keys";
import { db, USER_TTL_SECONDS } from "@/server/auth/users";
import { getSessionUser, hasSessionCookie } from "@/server/auth/session";
import { appDb } from "@/server/db/client";
import { checkRateLimit } from "@/server/rate-limit";
import { listed, listedAs } from "@/server/search";
import { findByRecord, findFavorite } from "@/server/tours/load";

/**
 * The tours an account has marked: its favorites and those it hides, each a Redis hash by our ID of the tour, deleted
 * with the account and expiring with it (src/server/auth/users.ts). Each keeps its record at the source and its title,
 * as a tour that is withdrawn and comes back gets a new ID. A tour can become the same as another one after it was
 * marked: it then counts as that one.
 */

/** What is stored of a marked tour, by its ID. */
interface MarkRecord {
  source: TourSource;
  externalId: string;
  activity: TourActivity;
  title: string;
}

/** The IDs as stored. The client turns those that look like numbers into numbers. */
async function storedIds(userId: string): Promise<Record<Mark, number[]>> {
  const p = db().pipeline();
  p.hkeys(markKey(userId, "favorites"));
  p.hkeys(markKey(userId, "hidden"));
  const [favorites, hidden] = await p.exec<[string[], string[]]>();
  return { favorites: favorites.map(Number), hidden: hidden.map(Number) };
}

/** The marked tours, by the ID they are listed with now. */
export async function getMarks(userId: string): Promise<Record<Mark, number[]>> {
  const { favorites, hidden } = await storedIds(userId);
  if (favorites.length + hidden.length === 0) {
    return { favorites, hidden };
  }
  const as = await listedAs();
  return { favorites: [...new Set(favorites.map(as))], hidden: [...new Set(hidden.map(as))] };
}

/** Mark a tour, in place of the other mark; refused when the account already has MAX_MARKS of them. */
export async function addMark(mark: Mark, userId: string, tourId: number): Promise<"added" | "too_many" | "not_found"> {
  const [tour, current] = await Promise.all([findFavorite(appDb(), tourId), getMarks(userId)]);
  if (!tour) {
    return "not_found";
  }
  const { id, ...record } = tour;
  if (current[mark].includes(id)) {
    return "added";
  }
  if (current[mark].length >= MAX_MARKS[mark]) {
    return "too_many";
  }
  const other = mark === "hidden" ? "favorites" : "hidden";
  if (current[other].includes(id)) {
    await removeMark(other, userId, id);
  }
  const p = db().pipeline();
  p.hset(markKey(userId, mark), { [id]: record });
  p.expire(markKey(userId, mark), USER_TTL_SECONDS);
  await p.exec();
  return "added";
}

/** Remove a mark, under every ID the tour was marked with. */
export async function removeMark(mark: Mark, userId: string, tourId: number): Promise<void> {
  const [ids, as] = await Promise.all([storedIds(userId), listedAs()]);
  const same = ids[mark].filter((id) => as(id) === as(tourId));
  if (same.length > 0) {
    await db().hdel(markKey(userId, mark), ...same.map(String));
  }
}

export const addFavorite = (userId: string, tourId: number) => addMark("favorites", userId, tourId);

/** The tours an account hides, of every activity, by title. */
async function hiddenTours(userId: string): Promise<{ id: number; title: string }[]> {
  const stored = (await db().hgetall<Record<string, MarkRecord>>(markKey(userId, "hidden"))) ?? {};
  return Object.entries(stored)
    .map(([id, { title }]) => ({ id: Number(id), title }))
    .sort((a, b) => a.title.localeCompare(b.title, "de"));
}

/**
 * The favorites by the ID they are listed with now, and those their source no longer has. One that came back under a
 * new ID is stored with that from then on, so its star is filled again everywhere.
 */
async function currentFavorites(userId: string) {
  const stored = (await db().hgetall<Record<string, MarkRecord>>(markKey(userId, "favorites"))) ?? {};
  const [as, isListed] = await Promise.all([listedAs(), listed()]);
  const tours = new Map<number, TourActivity>();
  const gone: { id: number; title: string }[] = [];
  await Promise.all(
    Object.entries(stored).map(async ([key, record]) => {
      const id = as(Number(key));
      if (await isListed({ id, activity: record.activity })) {
        tours.set(id, record.activity);
        return;
      }
      const returned = await findByRecord(appDb(), record);
      if (returned === null) {
        gone.push({ id, title: record.title });
        return;
      }
      const p = db().pipeline();
      p.hset(markKey(userId, "favorites"), { [returned]: record });
      p.hdel(markKey(userId, "favorites"), key);
      await p.exec();
      tours.set(returned, record.activity);
    }),
  );
  return { tours: [...tours].map(([id, activity]) => ({ id, activity })), gone };
}

/**
 * What `read` finds in the account of whoever sent the request; "failed" when it can't be read. Without a session
 * cookie this doesn't touch Redis.
 */
async function ofVisitor<T>(
  request: Pick<Request, "headers">,
  read: (userId: string) => Promise<T>,
): Promise<T | "signedOut" | "failed"> {
  if (!hasSessionCookie(request)) {
    return "signedOut";
  }
  try {
    // Any made-up cookie makes the server read Redis (`guardSessionRead`).
    if (!(await checkRateLimit(request, "search")).ok) {
      return "failed";
    }
    const userId = await getSessionUser(request);
    return userId ? await read(userId) : "signedOut";
  } catch (err) {
    unstable_rethrow(err);
    // eslint-disable-next-line no-console -- otherwise nothing would tell why the marks are missing.
    console.error("Reading the marked tours failed", err);
    return "failed";
  }
}

/** What the list needs of whoever sent the request. */
export interface VisitorMarks extends Record<Mark, ReadonlySet<number>> {
  isSignedIn: boolean;
}

/** To list the favorites first and leave out the hidden tours; null when they can't be read, as the list then has neither. */
export async function visitorMarks(request: Pick<Request, "headers">): Promise<VisitorMarks | null> {
  const marks = await ofVisitor(request, getMarks);
  if (marks === "failed") {
    return null;
  }
  const { favorites, hidden } = marks === "signedOut" ? { favorites: [], hidden: [] } : marks;
  return { isSignedIn: marks !== "signedOut", favorites: new Set(favorites), hidden: new Set(hidden) };
}

/** For the favorites' own page. */
export const favoritesOfVisitor = (request: Pick<Request, "headers">) => ofVisitor(request, currentFavorites);

/** For the hidden tours' own page. */
export const hiddenOfVisitor = (request: Pick<Request, "headers">) => ofVisitor(request, hiddenTours);
