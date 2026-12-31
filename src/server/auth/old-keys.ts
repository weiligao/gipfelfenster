import "server-only";
import type { Redis } from "@upstash/redis";
import { accountKeys, KEY_PREFIX } from "./keys";

/**
 * Until January 2027 the keys had no prefix, like UtoTouren's in the same database. An account is moved when it is next
 * used: only this site's visitors have its session cookies, passkeys and Google hashes, so UtoTouren's accounts stay
 * where they are. Remove this file in 2029, when the last old key has expired.
 */

const oldName = (key: string) => key.slice(KEY_PREFIX.length);

/** Move an account; keys already moved by a request at the same time are left alone. Renaming keeps their expiry. */
async function moveAccount(redis: Redis, userId: string, index: string): Promise<void> {
  const { account, sessions } = await accountKeys(redis, userId, oldName);
  const transaction = redis.multi();
  for (const key of new Set([...account, ...sessions, index])) {
    transaction.rename(oldName(key), key);
  }
  const results = await transaction.exec({ keepErrors: true });
  const failed = results.find(({ error }) => error && !error.includes("no such key"));
  if (failed) {
    throw new Error(`Moving an account failed: ${failed.error}`);
  }
}

/** The account that a session, a passkey or a Google account (`index`, its key) belongs to. */
export async function findAccount(redis: Redis, index: string): Promise<string | null> {
  const userId = await redis.get<string>(index);
  if (userId) {
    return userId;
  }
  const unmoved = await redis.get<string>(oldName(index));
  if (unmoved) {
    await moveAccount(redis, unmoved, index);
  }
  // Again even when there was nothing to move: another request may just have moved it.
  return redis.get<string>(index);
}
