import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { createHmac } from "node:crypto";
import { redis } from "@/server/redis";

/**
 * Per-client rate limiting for the account's routes, backed by Upstash Redis.
 *
 * Clients are identified by a truncated HMAC-SHA-256 of their IP address, keyed with
 * a server secret, so raw IPs are never stored and the stored keys cannot be reversed
 * by hashing all possible IPs. Counters expire after about two minutes (two windows).
 * Without Redis (local dev) or when Redis fails, requests are allowed through.
 */

/**
 * Requests per minute and client.
 * - auth: signing in and changing the account. Creating a passkey takes two.
 * - session: reading the account with a session cookie. Every page reads it once, so this
 *   only stops scripts that spend Redis commands with made-up cookies.
 * - favorites: marking tours and removing them.
 * - search: listing the favorites first, with a session cookie; every change of a filter searches.
 */
const LIMITS = { auth: 10, session: 60, favorites: 60, search: 120 };

export type RateLimitKind = keyof typeof LIMITS;

function limiter(kind: RateLimitKind): Ratelimit | null {
  return (
    redis &&
    new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(LIMITS[kind], "1 m"),
      prefix: `gipfelfenster:ratelimit:${kind}`,
    })
  );
}

const limiters: Record<RateLimitKind, Ratelimit | null> = {
  auth: limiter("auth"),
  session: limiter("session"),
  favorites: limiter("favorites"),
  search: limiter("search"),
};

/**
 * Secret for keying the IP hash. Reuses the Redis token: it is always set when rate
 * limiting is active and is never exposed to clients.
 */
const HASH_SECRET = process.env.KV_REST_API_TOKEN ?? "local-dev";

/**
 * Hashed client identifier derived from the client IP.
 * On Vercel, x-forwarded-for is set by the platform (client-supplied values are
 * overwritten), so its first entry is the real client IP.
 */
export function clientKey(request: Pick<Request, "headers">): string {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return createHmac("sha256", HASH_SECRET).update(ip).digest("hex").slice(0, 32);
}

type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

/** Count one request against a limit. */
export async function checkRateLimit(request: Pick<Request, "headers">, kind: RateLimitKind): Promise<RateLimitResult> {
  try {
    const result = await limiters[kind]?.limit(clientKey(request));
    return !result || result.success
      ? { ok: true }
      : { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((result.reset - Date.now()) / 1000)) };
  } catch (err) {
    // eslint-disable-next-line no-console -- otherwise nothing would tell that the limit is off.
    console.warn("Rate limit check failed:", err instanceof Error ? err.message : err);
    return { ok: true };
  }
}
