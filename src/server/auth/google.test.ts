import type * as Arctic from "arctic";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeUpstash } from "../../../e2e/fake-upstash";

vi.mock("@/server/redis", async () => {
  const { Redis } = await import("@upstash/redis");
  return { redis: new Redis({ url: "https://fake-upstash.test", token: "test" }) };
});

const idToken = vi.hoisted((): { claims: Record<string, unknown> } => ({ claims: {} }));
vi.mock("arctic", async (importOriginal) => {
  const actual = await importOriginal<typeof Arctic>();
  class Google extends actual.Google {
    override validateAuthorizationCode = vi.fn(() => Promise.resolve(new actual.OAuth2Tokens({ id_token: "token" })));
  }
  return { ...actual, Google, decodeIdToken: () => idToken.claims };
});

import { decodeFlow, encodeFlow, googleSub, signInWithGoogle, startGoogle } from "./google";
import { createUser, findUserByGoogle, getAccount, googleHash, linkGoogle } from "./users";

const request = new Request("https://gipfel.test/api/auth/google?next=/en");

beforeEach(() => {
  vi.stubEnv("AUTH_SECRET", "test-secret");
  vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");
  vi.stubGlobal("fetch", createFakeUpstash().fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("the redirect to Google", () => {
  it("asks only for the openid scope, with PKCE, returning to this site", () => {
    const { url, flow } = startGoogle(request, "/en", null);
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("scope")).toBe("openid");
    expect(url.searchParams.get("state")).toBe(flow.state);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("redirect_uri")).toBe("https://gipfel.test/api/auth/google/callback");
    expect(flow.next).toBe("/en");
  });

  it("needs the client credentials", () => {
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    expect(() => startGoogle(request, "/", null)).toThrow("GOOGLE_CLIENT_SECRET");
  });

  it("round-trips the flow through the cookie, rejecting anything else", () => {
    const flow = { state: "s", verifier: "v", next: "/account", favorite: 12 };
    expect(decodeFlow(encodeFlow(flow))).toEqual(flow);
    expect(decodeFlow(encodeFlow({ ...flow, favorite: null }))).toEqual({ ...flow, favorite: null });
    expect(decodeFlow(undefined)).toBeNull();
    expect(decodeFlow("not-base64-json")).toBeNull();
    expect(decodeFlow(Buffer.from(JSON.stringify({ state: "s" })).toString("base64url"))).toBeNull();
  });
});

describe("the callback", () => {
  it("reads only Google's account ID from the ID token", async () => {
    idToken.claims = { sub: "123", email: "someone@example.com" };
    await expect(googleSub(request, "code", "verifier")).resolves.toBe("123");
    idToken.claims = {};
    await expect(googleSub(request, "code", "verifier")).resolves.toBeNull();
  });

  it("creates an account the first time, and signs in to it after", async () => {
    const first = await signInWithGoogle("123", null);
    expect(first).toEqual({ userId: expect.any(String) });
    await expect(signInWithGoogle("123", null)).resolves.toEqual(first);
    if ("userId" in first) {
      await expect(getAccount(first.userId)).resolves.toEqual({ passkeys: [], google: true });
    }
  });

  it("links Google to the signed-in account", async () => {
    await createUser("u1");
    await expect(signInWithGoogle("123", "u1")).resolves.toEqual({ userId: "u1" });
    await expect(findUserByGoogle(googleHash("123"))).resolves.toBe("u1");
    await expect(signInWithGoogle("123", "u1")).resolves.toEqual({ userId: "u1" });
  });

  it("replaces the linked Google account when another is linked, so the old one can't sign in", async () => {
    await createUser("u1");
    await signInWithGoogle("old", "u1");
    // E.g. from an account page left open in another tab, where "Google verknüpfen" still shows.
    await expect(signInWithGoogle("new", "u1")).resolves.toEqual({ userId: "u1" });

    await expect(findUserByGoogle(googleHash("old"))).resolves.toBeNull();
    await expect(findUserByGoogle(googleHash("new"))).resolves.toBe("u1");
    const fresh = await signInWithGoogle("old", null);
    expect(fresh).not.toEqual({ userId: "u1" });
  });

  it("refuses a Google account that belongs to another account", async () => {
    await createUser("u1");
    await createUser("u2");
    await linkGoogle("u2", googleHash("123"));
    await expect(signInWithGoogle("123", "u1")).resolves.toEqual({ error: "in_use" });
    await expect(findUserByGoogle(googleHash("123"))).resolves.toBe("u2");
  });
});
