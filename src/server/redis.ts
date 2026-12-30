import "server-only";
import { Redis } from "@upstash/redis";

/**
 * Pick the Redis token. `next dev` and Vercel's previews only get the read-only one: a
 * preview has another address than the site, so a passkey made there would be an
 * account in the production database that nobody can use.
 */
export function redisToken(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const isReadOnly = env.NODE_ENV === "development" || env.VERCEL_ENV === "preview";
  return isReadOnly ? env.KV_REST_API_READ_ONLY_TOKEN : env.KV_REST_API_TOKEN;
}

const { url, token } = { url: process.env.KV_REST_API_URL, token: redisToken() };

/**
 * Upstash Redis, for the accounts and the rate limits; null without its variables (local development). Tried twice, not
 * the client's six times, which take over 4 seconds: while Redis is down, a signed-in visitor's search waits for it.
 */
export const redis = url && token ? new Redis({ url, token, retry: { retries: 1 } }) : null;
