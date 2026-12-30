import "server-only";
import type { Mark } from "@/lib/favorites";
import { redis } from "@/server/redis";
import type { Redis } from "@upstash/redis";
import { createHmac, randomBytes } from "node:crypto";

/**
 * Accounts in Redis, copied from UtoTouren. An account has no name or email: only a random
 * ID, its passkeys, optionally a linked Google account (as an HMAC of Google's ID) and its
 * favorites and hidden tours. Every key of an account expires 2 years after its last use; `refreshUser`
 * pushes that back, so abandoned accounts disappear by themselves.
 */

export const USER_TTL_SECONDS = 2 * 365 * 24 * 60 * 60;

const userKey = (userId: string) => `user:${userId}`;
const passkeysKey = (userId: string) => `user:${userId}:passkeys`;
export const markKey = (userId: string, mark: Mark) => `user:${userId}:${mark}`;
export const sessionsKey = (userId: string) => `user:${userId}:sessions`;
const passkeyIndexKey = (credentialId: string) => `passkey:${credentialId}`;
const googleIndexKey = (googleHash: string) => `google:${googleHash}`;

/** A passkey as stored: the public key in base64url, and when it was added. */
export interface StoredPasskey {
  publicKey: string;
  counter: number;
  transports?: string[];
  created: number;
}

/** What the account page shows. */
export interface AccountSummary {
  passkeys: { id: string; created: number }[];
  google: boolean;
}

/** The Redis client; accounts need one that can write (production, browser tests). */
export function db(): Redis {
  if (!redis) {
    throw new Error("Redis is not configured");
  }
  return redis;
}

/** A random ID: 128 bits, base64url. */
export function newId(): string {
  return randomBytes(16).toString("base64url");
}

/** Keyed hash of Google's account ID, so the raw ID is never stored. */
export function googleHash(sub: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is not set");
  }
  return createHmac("sha256", secret).update(sub).digest("base64url");
}

export async function createUser(userId: string): Promise<void> {
  const p = db().pipeline();
  p.hset(userKey(userId), { created: Date.now() });
  p.expire(userKey(userId), USER_TTL_SECONDS);
  await p.exec();
}

export async function userExists(userId: string): Promise<boolean> {
  return (await db().exists(userKey(userId))) === 1;
}

export async function getPasskeys(userId: string): Promise<Record<string, StoredPasskey>> {
  return (await db().hgetall<Record<string, StoredPasskey>>(passkeysKey(userId))) ?? {};
}

export async function getPasskey(userId: string, credentialId: string): Promise<StoredPasskey | null> {
  return db().hget<StoredPasskey>(passkeysKey(userId), credentialId);
}

export async function findUserByPasskey(credentialId: string): Promise<string | null> {
  return db().get<string>(passkeyIndexKey(credentialId));
}

export async function addPasskey(userId: string, credentialId: string, passkey: StoredPasskey): Promise<void> {
  const p = db().pipeline();
  p.hset(passkeysKey(userId), { [credentialId]: passkey });
  p.set(passkeyIndexKey(credentialId), userId);
  await p.exec();
  await refreshUser(userId);
}

export async function updatePasskeyCounter(userId: string, credentialId: string, counter: number): Promise<void> {
  const passkey = await getPasskey(userId, credentialId);
  if (passkey && passkey.counter !== counter) {
    await db().hset(passkeysKey(userId), { [credentialId]: { ...passkey, counter } });
  }
}

export async function findUserByGoogle(hash: string): Promise<string | null> {
  return db().get<string>(googleIndexKey(hash));
}

/**
 * Link a Google account. An account has at most one: linking another replaces it, and
 * the replaced one can no longer sign in.
 */
export async function linkGoogle(userId: string, hash: string): Promise<void> {
  const previous = await db().hget<string>(userKey(userId), "google");
  const p = db().pipeline();
  if (previous && previous !== hash) {
    p.del(googleIndexKey(previous));
  }
  p.hset(userKey(userId), { google: hash });
  p.set(googleIndexKey(hash), userId);
  await p.exec();
  await refreshUser(userId);
}

export async function getAccount(userId: string): Promise<AccountSummary | null> {
  const p = db().pipeline();
  p.hgetall<Record<string, unknown>>(userKey(userId));
  p.hgetall<Record<string, StoredPasskey>>(passkeysKey(userId));
  const [user, passkeys] = await p.exec<[Record<string, unknown> | null, Record<string, StoredPasskey> | null]>();
  if (!user) {
    return null;
  }
  return {
    passkeys: Object.entries(passkeys ?? {})
      .map(([id, passkey]) => ({ id, created: passkey.created }))
      .sort((a, b) => a.created - b.created),
    google: typeof user.google === "string",
  };
}

/** Sign-in methods; an account must keep at least one. */
function methodCount(account: AccountSummary): number {
  return account.passkeys.length + (account.google ? 1 : 0);
}

export type RemoveResult = "removed" | "last_method" | "not_found";

export async function removePasskey(userId: string, credentialId: string): Promise<RemoveResult> {
  const account = await getAccount(userId);
  if (!account?.passkeys.some((passkey) => passkey.id === credentialId)) {
    return "not_found";
  }
  if (methodCount(account) <= 1) {
    return "last_method";
  }
  const p = db().pipeline();
  p.hdel(passkeysKey(userId), credentialId);
  p.del(passkeyIndexKey(credentialId));
  await p.exec();
  return "removed";
}

export async function unlinkGoogle(userId: string): Promise<RemoveResult> {
  const account = await getAccount(userId);
  const hash = await db().hget<string>(userKey(userId), "google");
  if (!account || !hash) {
    return "not_found";
  }
  if (methodCount(account) <= 1) {
    return "last_method";
  }
  const p = db().pipeline();
  p.hdel(userKey(userId), "google");
  p.del(googleIndexKey(hash));
  await p.exec();
  return "removed";
}

/** Every key that belongs to an account, including the indexes that point to it. */
async function allKeys(userId: string): Promise<string[]> {
  const p = db().pipeline();
  p.hkeys(passkeysKey(userId));
  p.hget<string>(userKey(userId), "google");
  p.smembers(sessionsKey(userId));
  const [credentialIds, hash, sessions] = await p.exec<[string[], string | null, string[]]>();
  return [
    userKey(userId),
    passkeysKey(userId),
    sessionsKey(userId),
    markKey(userId, "favorites"),
    markKey(userId, "hidden"),
    ...credentialIds.map(passkeyIndexKey),
    ...(hash ? [googleIndexKey(hash)] : []),
    ...sessions.map((session) => `session:${session}`),
  ];
}

/** Push back the expiry of every key of an account (not its sessions, which expire sooner). */
export async function refreshUser(userId: string): Promise<void> {
  const keys = (await allKeys(userId)).filter((key) => !key.startsWith("session:"));
  const p = db().pipeline();
  for (const key of keys) {
    p.expire(key, USER_TTL_SECONDS);
  }
  await p.exec();
}

/** Delete an account with everything that belongs to it, including its sessions on every device. */
export async function deleteUser(userId: string): Promise<void> {
  await db().del(...(await allKeys(userId)));
}
