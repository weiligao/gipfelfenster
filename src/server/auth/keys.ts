import "server-only";
import type { Redis } from "@upstash/redis";
import type { Mark } from "@/lib/favorites";

/** The Redis keys of accounts. UtoTouren keeps its own in the same database, under `uto-touren:`. */
export const KEY_PREFIX = "gipfelfenster:";

export const userKey = (userId: string) => `${KEY_PREFIX}user:${userId}`;
export const passkeysKey = (userId: string) => `${userKey(userId)}:passkeys`;
export const markKey = (userId: string, mark: Mark) => `${userKey(userId)}:${mark}`;
export const sessionsKey = (userId: string) => `${userKey(userId)}:sessions`;
export const passkeyIndexKey = (credentialId: string) => `${KEY_PREFIX}passkey:${credentialId}`;
export const googleIndexKey = (googleHash: string) => `${KEY_PREFIX}google:${googleHash}`;
export const sessionKey = (tokenHash: string) => `${KEY_PREFIX}session:${tokenHash}`;
export const challengeKey = (id: string) => `${KEY_PREFIX}webauthn:challenge:${id}`;

/**
 * Every key that belongs to an account: its own, including the indexes that point to it, and those of its sessions.
 * `stored` is the name a key is read under (old-keys.ts).
 */
export async function accountKeys(redis: Redis, userId: string, stored = (key: string) => key) {
  const p = redis.pipeline();
  p.hkeys(stored(passkeysKey(userId)));
  p.hget<string>(stored(userKey(userId)), "google");
  p.smembers(stored(sessionsKey(userId)));
  const [credentialIds, hash, sessions] = await p.exec<[string[], string | null, string[]]>();
  return {
    account: [
      userKey(userId),
      passkeysKey(userId),
      sessionsKey(userId),
      markKey(userId, "favorites"),
      markKey(userId, "hidden"),
      ...credentialIds.map(passkeyIndexKey),
      ...(hash ? [googleIndexKey(hash)] : []),
    ],
    sessions: sessions.map(sessionKey),
  };
}
