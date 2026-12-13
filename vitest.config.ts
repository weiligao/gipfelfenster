import { resolve } from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(__dirname, "src"),
      // `server-only` throws outside Next's server build; unit tests run server code directly.
      "server-only": resolve(__dirname, "node_modules/server-only/empty.js"),
    },
  },
  test: {
    // Unit tests only; browser tests in e2e/ run with Playwright (npm run test:e2e).
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/**/*.{ts,tsx}"],
      // The schema is declarations only; CI applies its migrations to a real database.
      exclude: ["src/**/*.test.{ts,tsx}", "src/app/globals.css", "src/server/db/schema.ts"],
      // Logic layers must stay well tested. Pages and components are covered by the
      // browser tests (e2e/) instead and have no floor here.
      thresholds: {
        "src/lib/**": { lines: 90, branches: 90, functions: 90, statements: 90 },
        "src/server/**": { lines: 85, branches: 80, functions: 85, statements: 85 },
      },
    },
  },
});
