/**
 * Starts the built app for the browser tests, at noon of the day the sample tours were loaded for. With the real
 * clock, tests that run past midnight would search a day later than the sample is made for.
 * Usage: tsx e2e/start.ts <port>
 */
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { sampleDay } from "./sample-day";

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(port: string) {
  const day = await sampleDay();
  const next = spawn(
    "node",
    ["--require", resolve("e2e/clock.ts"), "node_modules/next/dist/bin/next", "start", "--port", port],
    {
      stdio: "inherit",
      env: { ...process.env, E2E_NOW: `${day}T11:00:00Z` },
    },
  );
  next.on("exit", (code) => process.exit(code ?? 0));
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => next.kill(signal));
  }
}

const [port] = process.argv.slice(2);
if (!port) {
  throw new Error("Usage: tsx e2e/start.ts <port>");
}
void main(port);
