import "server-only";
import { redis } from "@/server/redis";
import { createHash, randomBytes } from "node:crypto";
import { sessionKey, sessionsKey } from "./keys";
import { findAccount } from "./old-keys";
import { db, refreshUser, USER_TTL_SECONDS } from "./users";

/**
 * Sessions: the browser holds a random token in an HttpOnly cookie; Redis holds only
 * its SHA-256 hash, so a copy of the database can't be used to sign in. A session
 * lasts 180 days after its last use. Using it pushes that back, at most once a day,
 * and at the same time pushes back the account's 2-year expiry.
 */

export const SESSION_COOKIE = "__Host-session";
export const SESSION_TTL_SECONDS = 180 * 24 * 60 * 60;
const DAY_SECONDS = 24 * 60 * 60;
/** The cookie outlives the session; Redis decides when a session ends. 400 days is browsers' cap. */
const COOKIE_MAX_AGE_SECONDS = 400 * DAY_SECONDS;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Options for the session cookie, for `NextResponse.cookies.set`. */
export function sessionCookie(token: string) {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: COOKIE_MAX_AGE_SECONDS,
  };
}

/** Start a session for an account; returns the token for the cookie. */
export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(token);
  const p = db().pipeline();
  p.set(sessionKey(tokenHash), userId, { ex: SESSION_TTL_SECONDS });
  p.sadd(sessionsKey(userId), tokenHash);
  p.expire(sessionsKey(userId), USER_TTL_SECONDS);
  await p.exec();
  await refreshUser(userId);
  return token;
}

/** A request, or a page's `headers()`. */
type WithHeaders = Pick<Request, "headers">;

/** The session token from a request's cookies, if any. */
function tokenOf(request: WithHeaders): string | null {
  const cookies = request.headers.get("cookie") ?? "";
  for (const part of cookies.split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === SESSION_COOKIE) {
      return value.join("=") || null;
    }
  }
  return null;
}

/** Whether the request carries a session cookie, so that reading its session would cost a Redis read. */
export function hasSessionCookie(request: WithHeaders): boolean {
  return tokenOf(request) !== null;
}

/**
 * The signed-in account's ID, or null. Without a session cookie this doesn't touch
 * Redis, so visitors who never sign in cost nothing.
 */
export async function getSessionUser(request: WithHeaders): Promise<string | null> {
  const token = tokenOf(request);
  if (!token || !redis) {
    return null;
  }
  const key = sessionKey(hashToken(token));
  const p = redis.pipeline();
  p.get<string>(key);
  p.ttl(key);
  const [userId, ttl] = await p.exec<[string | null, number]>();
  if (!userId) {
    return findAccount(redis, key);
  }
  if (ttl < SESSION_TTL_SECONDS - DAY_SECONDS) {
    await redis.expire(key, SESSION_TTL_SECONDS);
    await refreshUser(userId);
  }
  return userId;
}

/** End the request's session, if it has one. */
export async function destroySession(request: Request): Promise<void> {
  const token = tokenOf(request);
  if (!token || !redis) {
    return;
  }
  const tokenHash = hashToken(token);
  const key = sessionKey(tokenHash);
  const userId = await findAccount(redis, key);
  const p = redis.pipeline();
  p.del(key);
  if (userId) {
    p.srem(sessionsKey(userId), tokenHash);
  }
  await p.exec();
}
