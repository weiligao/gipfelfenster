// Runs the checks CI runs before the build, one after another, and reports each one's
// exit code; it doesn't stop at the first failure, so one run shows everything to fix.
// Left out: the weather extractor's Python tests, which need its requirements installed
// (see .claude/skills/verify-change), the build and the browser tests (npm run build,
// npm run test:e2e), which take longer and are only needed for some changes.
// Usage: npm run check
import { spawnSync } from "node:child_process";

/** [name, command]; an npm script unless a command is given. */
const CHECKS = [
  ["lint"],
  ["format:check"],
  ["typecheck"],
  // As CI: loads the import's entry point and stops at its usage message, before any
  // request; catches module-format errors that the type check misses.
  ["import starts", 'npm run import:camptocamp 2>&1 | grep -q "Usage:"'],
  ["lint:architecture"],
  ["lint:unused"],
  ["lint:md"],
  ["lint:paths"],
  ["lint:wording"],
  ["lint:mermaid"],
  ["test:coverage"],
];

const failed = [];
for (const [name, command] of CHECKS) {
  process.stdout.write(`\n> ${command ?? `npm run ${name}`}\n`);
  const { status } = command
    ? spawnSync(command, { shell: true, stdio: "inherit" })
    : spawnSync("npm", ["run", "--silent", name], { stdio: "inherit" });
  if (status !== 0) {
    failed.push(`${name} (exit ${status})`);
  }
}

process.stdout.write(`\n${CHECKS.length - failed.length} of ${CHECKS.length} checks passed.\n`);
if (failed.length > 0) {
  process.stdout.write(`Failed: ${failed.join(", ")}\n`);
  process.exit(1);
}
