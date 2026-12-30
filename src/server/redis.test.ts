import { describe, expect, it } from "vitest";
import { redisToken } from "./redis";

const TOKENS = { KV_REST_API_TOKEN: "read-write", KV_REST_API_READ_ONLY_TOKEN: "read-only" };
const env = (values: Record<string, string>) => ({ ...TOKENS, ...values }) as unknown as NodeJS.ProcessEnv;

describe("redisToken", () => {
  it("never writes to production's accounts from a preview or the dev server", () => {
    expect(redisToken(env({ NODE_ENV: "production", VERCEL_ENV: "preview" }))).toBe("read-only");
    expect(redisToken(env({ NODE_ENV: "development" }))).toBe("read-only");
    expect(redisToken({ NODE_ENV: "development", KV_REST_API_TOKEN: "read-write" })).toBeUndefined();
  });

  it("writes in production", () => {
    expect(redisToken(env({ NODE_ENV: "production", VERCEL_ENV: "production" }))).toBe("read-write");
  });
});
