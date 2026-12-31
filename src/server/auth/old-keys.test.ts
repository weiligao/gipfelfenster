import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeUpstash } from "../../../e2e/fake-upstash";

vi.mock("@/server/redis", async () => {
  const { Redis } = await import("@upstash/redis");
  return { redis: new Redis({ url: "https://fake-upstash.test", token: "test", retry: false }) };
});

import { KEY_PREFIX, markKey } from "./keys";
import { createSession, destroySession, getSessionUser, SESSION_COOKIE } from "./session";
import { addPasskey, createUser, db, deleteUser, findUserByGoogle, findUserByPasskey, linkGoogle } from "./users";

let fake: ReturnType<typeof createFakeUpstash>;
/** Two sessions of the account. */
let tokens: [string, string];

const withCookie = (token: string) =>
  new Request("https://site.test/", { headers: { cookie: `${SESSION_COOKIE}=${token}` } });
const unprefixed = () => fake.keys().filter((key) => !key.startsWith(KEY_PREFIX));

/** An account with every kind of key, all under their old names. */
beforeEach(async () => {
  fake = createFakeUpstash({ now: () => Date.now() });
  vi.stubGlobal("fetch", fake.fetch);
  await createUser("u1");
  await addPasskey("u1", "cred", { publicKey: "cGs", counter: 0, created: 1 });
  await linkGoogle("u1", "g-hash");
  await db().hset(markKey("u1", "favorites"), { 12: { title: "Tour 12" } });
  await db().hset(markKey("u1", "hidden"), { 7: { title: "Tour 7" } });
  tokens = [await createSession("u1"), await createSession("u1")];
  for (const key of fake.keys()) {
    await db().rename(key, key.slice(KEY_PREFIX.length));
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("accounts under their old keys", () => {
  it.each([
    ["session", () => getSessionUser(withCookie(tokens[0]))],
    ["passkey", () => findUserByPasskey("cred")],
    ["Google account", () => findUserByGoogle("g-hash")],
  ])("are moved whole, with their expiry, when found by a %s", async (_by, find) => {
    const before = new Map([...fake.data].map(([key, entry]) => [`${KEY_PREFIX}${key}`, entry]));

    await expect(find()).resolves.toBe("u1");

    expect(before.size).toBe(9);
    expect(new Map(fake.data)).toEqual(before);
  });

  it("are found by requests at the same time", async () => {
    const requests = [0, 1, 0, 1].map((i) => getSessionUser(withCookie(tokens[i] ?? "")));
    await expect(Promise.all(requests)).resolves.toEqual(["u1", "u1", "u1", "u1"]);
    expect(unprefixed()).toEqual([]);
  });

  it("can be signed out of and deleted", async () => {
    await destroySession(withCookie(tokens[0]));
    await expect(getSessionUser(withCookie(tokens[0]))).resolves.toBeNull();
    await deleteUser("u1");
    expect(fake.keys()).toEqual([]);
  });

  it("stay where they are when someone else signs in, like UtoTouren's", async () => {
    const before = unprefixed();
    await createUser("u2");
    const token = await createSession("u2");
    await expect(getSessionUser(withCookie(token))).resolves.toBe("u2");
    await expect(getSessionUser(withCookie("unknown"))).resolves.toBeNull();
    await expect(findUserByPasskey("other")).resolves.toBeNull();
    expect(unprefixed()).toEqual(before);
  });
});
