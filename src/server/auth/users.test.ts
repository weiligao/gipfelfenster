import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeUpstash } from "../../../e2e/fake-upstash";

vi.mock("@/server/redis", async () => {
  const { Redis } = await import("@upstash/redis");
  return { redis: new Redis({ url: "https://fake-upstash.test", token: "test" }) };
});

import { createSession } from "./session";
import {
  addPasskey,
  createUser,
  deleteUser,
  findUserByGoogle,
  findUserByPasskey,
  getAccount,
  getPasskey,
  googleHash,
  linkGoogle,
  removePasskey,
  unlinkGoogle,
  updatePasskeyCounter,
  USER_TTL_SECONDS,
} from "./users";

let fake: ReturnType<typeof createFakeUpstash>;
const passkey = (created: number) => ({ publicKey: "cGs", counter: 0, transports: ["internal"], created });
const ttl = (key: string) => (fake.handle("/", JSON.stringify(["ttl", key]), false).json as { result: number }).result;

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "test-secret");
  fake = createFakeUpstash();
  vi.stubGlobal("fetch", fake.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("accounts", () => {
  it("stores passkeys and finds the account by passkey", async () => {
    await createUser("u1");
    await addPasskey("u1", "cred-b", passkey(2));
    await addPasskey("u1", "cred-a", passkey(1));

    await expect(findUserByPasskey("cred-a")).resolves.toBe("u1");
    await expect(getPasskey("u1", "cred-b")).resolves.toEqual(passkey(2));
    await expect(getAccount("u1")).resolves.toEqual({
      passkeys: [
        { id: "cred-a", created: 1 },
        { id: "cred-b", created: 2 },
      ],
      google: false,
    });
  });

  it("gives every key of an account the 2-year expiry", async () => {
    await createUser("u1");
    await addPasskey("u1", "cred", passkey(1));
    await linkGoogle("u1", "g-hash");

    for (const key of ["user:u1", "user:u1:passkeys", "passkey:cred", "google:g-hash"].map(
      (name) => `gipfelfenster:${name}`,
    )) {
      expect(ttl(key)).toBe(USER_TTL_SECONDS);
    }
  });

  it("has no account for an unknown ID", async () => {
    await expect(getAccount("nobody")).resolves.toBeNull();
  });

  it("updates a passkey's signature counter", async () => {
    await createUser("u1");
    await addPasskey("u1", "cred", passkey(1));
    await updatePasskeyCounter("u1", "cred", 5);
    await expect(getPasskey("u1", "cred")).resolves.toMatchObject({ counter: 5, created: 1 });
  });

  it("hashes Google's ID with the secret, never storing it", () => {
    const hash = googleHash("google-sub-123");
    expect(hash).not.toContain("123");
    expect(hash).toBe(googleHash("google-sub-123"));
    vi.stubEnv("AUTH_SECRET", "other");
    expect(googleHash("google-sub-123")).not.toBe(hash);
    vi.stubEnv("AUTH_SECRET", "");
    expect(() => googleHash("x")).toThrow("AUTH_SECRET");
  });

  it("links and unlinks Google", async () => {
    await createUser("u1");
    await addPasskey("u1", "cred", passkey(1));
    await linkGoogle("u1", "g-hash");
    await expect(findUserByGoogle("g-hash")).resolves.toBe("u1");
    await expect(getAccount("u1")).resolves.toMatchObject({ google: true });

    await expect(unlinkGoogle("u1")).resolves.toBe("removed");
    await expect(findUserByGoogle("g-hash")).resolves.toBeNull();
    await expect(unlinkGoogle("u1")).resolves.toBe("not_found");
  });

  it("never removes the last sign-in method", async () => {
    await createUser("u1");
    await addPasskey("u1", "cred", passkey(1));
    await expect(removePasskey("u1", "cred")).resolves.toBe("last_method");
    await addPasskey("u1", "cred-b", passkey(2));
    await expect(removePasskey("u1", "cred-b")).resolves.toBe("removed");

    await linkGoogle("u1", "g-hash");
    await expect(removePasskey("u1", "cred")).resolves.toBe("removed");
    await expect(findUserByPasskey("cred")).resolves.toBeNull();
    await expect(unlinkGoogle("u1")).resolves.toBe("last_method");
    await expect(removePasskey("u1", "other")).resolves.toBe("not_found");
  });

  it("deletes an account with every key, including its sessions and indexes", async () => {
    await createUser("u1");
    await addPasskey("u1", "cred", passkey(1));
    await linkGoogle("u1", "g-hash");
    await createSession("u1");
    await createSession("u1");
    await createUser("u2");

    await deleteUser("u1");
    expect(fake.keys()).toEqual(["gipfelfenster:user:u2"]);
  });
});
