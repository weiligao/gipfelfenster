#!/usr/bin/env node
/**
 * Claude Code Stop hook: before Claude ends its turn, typecheck the project, run the
 * unit tests related to uncommitted changes (`vitest run --changed`) and, when src/
 * changed, the architecture rules (`lint:architecture`, about 2 s).
 *
 * Only runs when TypeScript files under src/, e2e/, pipelines/ or scripts/ have
 * uncommitted changes, so turns that only answer questions stay fast. If a check fails, exits with code 2:
 * Claude sees the output and keeps working instead of reporting the task as done.
 * When Claude is already continuing because of this hook (stop_hook_active), it lets
 * the turn end, so a check Claude can't fix never traps it in a loop.
 *
 * This is a quick guard, not the full verification: the verify-change skill and CI
 * still run lint, the architecture rules, the build and the browser tests.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const MAX_OUTPUT_CHARS = 4000;

let payload = {};
try {
  payload = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0); // Not a payload we understand; never get in the way.
}
if (payload.stop_hook_active) {
  process.exit(0);
}

function run(command, args) {
  return spawnSync(command, args, { cwd: projectDir, encoding: "utf8", env: { ...process.env, CI: "1" } });
}

const status = run("git", ["status", "--porcelain", "--untracked-files=all"]);
if (status.status !== 0) {
  process.exit(0);
}
const changed = status.stdout
  .split("\n")
  .map((line) => line.slice(3).split(" -> ").at(-1) ?? "")
  .filter((file) => /^(src|e2e|pipelines|scripts)\/.*\.(tsx?|mts)$/.test(file));
if (changed.length === 0) {
  process.exit(0);
}

const checks = [
  ["Type check", "npm", ["run", "typecheck", "--silent"]],
  ["Unit tests for changed files", "npx", ["vitest", "run", "--changed", "--passWithNoTests"]],
];
if (changed.some((file) => file.startsWith("src/"))) {
  checks.push(["Architecture rules", "npm", ["run", "lint:architecture", "--silent"]]);
}

const failures = [];
for (const [name, command, args] of checks) {
  const result = run(command, args);
  if (result.status !== 0) {
    const output = `${result.stdout}${result.stderr}`.trim();
    failures.push(`## ${name} failed (exit ${result.status})\n${output.slice(-MAX_OUTPUT_CHARS)}`);
  }
}

if (failures.length > 0) {
  process.stderr.write(
    `Checks failed for the uncommitted changes (${changed.length} TypeScript file(s)). ` +
      `Fix them before finishing, or say plainly that they fail and why.\n\n${failures.join("\n\n")}\n`,
  );
  process.exit(2);
}
process.exit(0);
