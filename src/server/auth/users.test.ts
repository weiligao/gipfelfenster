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
  findUserByPasskey,
  getAccount,
  getPasskey,
  removePasskey,
  updatePasskeyCounter,
  USER_TTL_SECONDS,
} from "./users";

let fake: ReturnType<typeof createFakeUpstash>;
const passkey = (created: number) => ({ publicKey: "cGs", counter: 0, transports: ["internal"], created });
const ttl = (key: string) => (fake.handle("/", JSON.stringify(["ttl", key]), false).json as { result: number }).result;

beforeEach(() => {
  fake = createFakeUpstash();
  vi.stubGlobal("fetch", fake.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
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
    });
  });

  it("gives every key of an account the 2-year expiry", async () => {
    await createUser("u1");
    await addPasskey("u1", "cred", passkey(1));

    for (const key of ["user:u1", "user:u1:passkeys", "passkey:cred"]) {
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

  it("never removes the last passkey", async () => {
    await createUser("u1");
    await addPasskey("u1", "cred", passkey(1));
    await expect(removePasskey("u1", "cred")).resolves.toBe("last_passkey");
    await addPasskey("u1", "cred-b", passkey(2));
    await expect(removePasskey("u1", "cred")).resolves.toBe("removed");
    await expect(findUserByPasskey("cred")).resolves.toBeNull();
    await expect(removePasskey("u1", "other")).resolves.toBe("not_found");
  });

  it("deletes an account with every key, including its sessions and indexes", async () => {
    await createUser("u1");
    await addPasskey("u1", "cred", passkey(1));
    await createSession("u1");
    await createSession("u1");
    await createUser("u2");

    await deleteUser("u1");
    expect(fake.keys()).toEqual(["user:u2"]);
  });
});
