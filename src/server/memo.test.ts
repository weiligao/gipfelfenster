import { describe, expect, it, vi } from "vitest";
import { createMemo } from "./memo";

describe("createMemo", () => {
  it("loads each key once and shares a load in progress", async () => {
    const memo = createMemo<number>();
    const load = vi.fn(async () => 1);
    const [a, b] = await Promise.all([memo.get("k", load), memo.get("k", load)]);
    expect([a, b, await memo.get("k", load)]).toEqual([1, 1, 1]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("doesn't keep a failed load", async () => {
    const memo = createMemo<number>();
    await expect(memo.get("k", () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    expect(await memo.get("k", async () => 2)).toBe(2);
  });

  it("drops the keys that fail the predicate", async () => {
    const memo = createMemo<string>();
    await memo.get("a", async () => "old a");
    await memo.get("b", async () => "old b");
    memo.retain((key) => key === "b");
    expect(await memo.get("a", async () => "new a")).toBe("new a");
    expect(await memo.get("b", async () => "new b")).toBe("old b");
  });
});
