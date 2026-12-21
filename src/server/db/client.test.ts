import { afterEach, describe, expect, it, vi } from "vitest";
import { createDb } from "./client";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createDb", () => {
  it("logs an idle connection that fails instead of crashing", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // No connection is opened until a query runs.
    const { db, close } = createDb("postgres://localhost:1/none");
    expect(() => db.$client.emit("error", new Error("terminating connection"))).not.toThrow();
    expect(log).toHaveBeenCalledWith("Idle database connection failed: terminating connection");
    await close();
  });
});
