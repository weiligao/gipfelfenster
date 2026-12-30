/**
 * Starts the built app for the browser tests, at noon of the day the sample tours were loaded for. With the real
 * clock, tests that run past midnight would search a day later than the sample is made for.
 * Accounts are stored in a fake Redis that starts empty (`fake-upstash.ts`).
 * Usage: tsx e2e/start.ts <port>
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { resolve } from "node:path";
import { createFakeUpstash } from "./fake-upstash";
import { sampleDay } from "./sample-day";

/** Serves an empty fake Redis on a free port of this machine; returns its address. */
async function startRedis(): Promise<string> {
  const fake = createFakeUpstash();
  const server = createServer((request, response) => {
    void request.toArray().then((chunks) => {
      const isBase64 = request.headers["upstash-encoding"] === "base64";
      const { status, json } = fake.handle(request.url ?? "/", chunks.join(""), isBase64);
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(json));
    });
  });
  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

// No top-level await: tsx runs this file as CommonJS (package.json has no "type").
async function main(port: string) {
  const [day, redisUrl] = await Promise.all([sampleDay(), startRedis()]);
  const next = spawn(
    "node",
    ["--require", resolve("e2e/clock.ts"), "node_modules/next/dist/bin/next", "start", "--port", port],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        E2E_NOW: `${day}T11:00:00Z`,
        // Before any in .env.local, so no real credentials load.
        KV_REST_API_URL: redisUrl,
        KV_REST_API_TOKEN: "e2e",
        AUTH_SECRET: "e2e-auth-secret",
        GOOGLE_CLIENT_ID: "e2e-client-id",
        GOOGLE_CLIENT_SECRET: "e2e-client-secret",
      },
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
