import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeUpstash } from "../../../e2e/fake-upstash";

vi.mock("@/server/redis", async () => {
  const { Redis } = await import("@upstash/redis");
  return { redis: new Redis({ url: "https://fake-upstash.test", token: "test" }) };
});

import {
  createSession,
  destroySession,
  getSessionUser,
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  sessionCookie,
} from "./session";
import { createUser, USER_TTL_SECONDS } from "./users";

let fake: ReturnType<typeof createFakeUpstash>;
const DAY = 24 * 60 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-19T12:00:00Z"));
  fake = createFakeUpstash({ now: () => Date.now() });
  vi.stubGlobal("fetch", fake.fetch);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const withCookie = (token: string) =>
  new Request("https://site.test/", { headers: { cookie: `a=1; ${SESSION_COOKIE}=${token}` } });

describe("sessions", () => {
  it("signs a browser in, keeping only a hash of the token", async () => {
    await createUser("user1");
    const token = await createSession("user1");

    await expect(getSessionUser(withCookie(token))).resolves.toBe("user1");
    expect(fake.keys().some((key) => key.includes(token))).toBe(false);
    expect(sessionCookie(token)).toMatchObject({ name: "__Host-session", httpOnly: true, secure: true, path: "/" });
  });

  it("knows no one without a cookie, or with an unknown token", async () => {
    await expect(getSessionUser(new Request("https://site.test/"))).resolves.toBeNull();
    await expect(getSessionUser(withCookie("nope"))).resolves.toBeNull();
  });

  it("ends 180 days after the last use, and each day of use pushes that back", async () => {
    await createUser("user1");
    const token = await createSession("user1");

    vi.setSystemTime(Date.now() + 100 * DAY);
    await expect(getSessionUser(withCookie(token))).resolves.toBe("user1");
    vi.setSystemTime(Date.now() + 179 * DAY);
    await expect(getSessionUser(withCookie(token))).resolves.toBe("user1");
    vi.setSystemTime(Date.now() + SESSION_TTL_SECONDS * 1000 + 1000);
    await expect(getSessionUser(withCookie(token))).resolves.toBeNull();
  });

  it("pushes back the account's expiry when used on a new day", async () => {
    await createUser("user1");
    const token = await createSession("user1");
    vi.setSystemTime(Date.now() + 2 * DAY);
    await getSessionUser(withCookie(token));

    const ttl = fake.handle("/", JSON.stringify(["ttl", "gipfelfenster:user:user1"]), false).json as { result: number };
    expect(ttl.result).toBe(USER_TTL_SECONDS);
  });

  it("signs out", async () => {
    await createUser("user1");
    const token = await createSession("user1");
    await destroySession(withCookie(token));

    await expect(getSessionUser(withCookie(token))).resolves.toBeNull();
    expect(fake.keys().filter((key) => key.includes("session:"))).toEqual([]);
  });
});
