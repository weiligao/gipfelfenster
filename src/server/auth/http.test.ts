import { beforeEach, describe, expect, it, vi } from "vitest";

const checkRateLimit = vi.hoisted(() => vi.fn());
vi.mock("@/server/rate-limit", () => ({ checkRateLimit }));
vi.mock("./session", async (importOriginal) => ({
  hasSessionCookie: (await importOriginal<typeof SessionModule>()).hasSessionCookie,
  createSession: vi.fn(),
  sessionCookie: vi.fn(),
}));

import { NextResponse } from "next/server";
import { clearCookie, guardAuthRequest, guardSessionRead, removeResponse } from "./http";
import type * as SessionModule from "./session";

const post = (origin: string) =>
  new Request("https://gipfel.test/api/auth/logout", { method: "POST", headers: { origin } });

beforeEach(() => {
  checkRateLimit.mockReset().mockResolvedValue({ ok: true });
});

describe("guardAuthRequest", () => {
  it("lets this site's requests through", async () => {
    await expect(guardAuthRequest(post("https://gipfel.test"))).resolves.toBeNull();
    expect(checkRateLimit).toHaveBeenCalledWith(expect.any(Request), "auth");
  });

  it("refuses requests from other sites", async () => {
    expect((await guardAuthRequest(post("https://evil.test")))?.status).toBe(403);
  });

  it("answers 429 over the limit", async () => {
    checkRateLimit.mockResolvedValue({ ok: false, retryAfterSeconds: 7 });
    const response = await guardAuthRequest(post("https://gipfel.test"));
    expect(response?.status).toBe(429);
    expect(response?.headers.get("Retry-After")).toBe("7");
  });
});

describe("guardSessionRead", () => {
  const read = (cookie?: string) =>
    new Request("https://gipfel.test/api/account", cookie ? { headers: { cookie } } : undefined);

  it("doesn't count requests without a session cookie", async () => {
    await expect(guardSessionRead(read("a=1"))).resolves.toBeNull();
    expect(checkRateLimit).not.toHaveBeenCalled();
  });

  it("counts requests with a session cookie, made up or not", async () => {
    await expect(guardSessionRead(read("__Host-session=made-up"))).resolves.toBeNull();
    expect(checkRateLimit).toHaveBeenCalledWith(expect.any(Request), "session");
  });

  it("answers 429 over the limit", async () => {
    checkRateLimit.mockResolvedValue({ ok: false, retryAfterSeconds: 5 });
    const response = await guardSessionRead(read("__Host-session=made-up"));
    expect(response?.status).toBe(429);
    expect(response?.headers.get("Retry-After")).toBe("5");
  });
});

describe("helpers", () => {
  it("clears a __Host- cookie with the attributes the prefix requires", () => {
    const header = clearCookie(NextResponse.json({}), "__Host-session").headers.get("set-cookie") ?? "";
    expect(header).toMatch(/__Host-session=;/);
    expect(header).toMatch(/Path=\//);
    expect(header).toMatch(/Secure/);
    expect(header).toMatch(/Max-Age=0/);
  });

  it("answers removing a passkey", () => {
    expect(removeResponse("removed").status).toBe(200);
    expect(removeResponse("last_passkey").status).toBe(409);
    expect(removeResponse("not_found").status).toBe(404);
  });
});
