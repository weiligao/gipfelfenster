// Runs every check CI runs before the build, one after another, and reports each one's
// exit code; it doesn't stop at the first failure, so one run shows everything to fix.
// The build and the browser tests are separate (npm run build, npm run test:e2e): they
// take longer and are only needed for some changes (see .claude/skills/verify-change).
// Usage: npm run check
import { spawnSync } from "node:child_process";

const CHECKS = [
  "lint",
  "format:check",
  "typecheck",
  "lint:architecture",
  "lint:unused",
  "lint:md",
  "lint:paths",
  "lint:wording",
  "lint:mermaid",
  "test:coverage",
];

const failed = [];
for (const check of CHECKS) {
  process.stdout.write(`\n> npm run ${check}\n`);
  const { status } = spawnSync("npm", ["run", "--silent", check], { stdio: "inherit" });
  if (status !== 0) {
    failed.push(`${check} (exit ${status})`);
  }
}

process.stdout.write(`\n${CHECKS.length - failed.length} of ${CHECKS.length} checks passed.\n`);
if (failed.length > 0) {
  process.stdout.write(`Failed: ${failed.join(", ")}\n`);
  process.exit(1);
}
