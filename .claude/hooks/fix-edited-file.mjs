#!/usr/bin/env node
/**
 * Claude Code PostToolUse hook (Edit|Write): fix and format the edited file.
 *
 * 1. .ts/.tsx/.mjs/.js files: `eslint --fix`.
 * 2. Any file Prettier knows: `prettier --write` (files in .prettierignore are skipped).
 *
 * Runs ESLint first so Prettier formats its fixes. If lint problems remain that
 * --fix can't resolve, exits with code 2 so Claude sees the ESLint output and fixes
 * the rest; otherwise exits 0 silently. Only touches files inside this project.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

let filePath;
try {
  const payload = JSON.parse(readFileSync(0, "utf8"));
  filePath = payload.tool_response?.filePath ?? payload.tool_input?.file_path;
} catch {
  process.exit(0); // Not a payload we understand; never get in the way.
}
if (!filePath) {
  process.exit(0);
}

const absolute = path.resolve(projectDir, filePath);
const relative = path.relative(projectDir, absolute);
if (relative.startsWith("..") || path.isAbsolute(relative) || relative.startsWith("node_modules")) {
  process.exit(0);
}
if (!existsSync(absolute)) {
  process.exit(0);
}

const bin = (name) => path.join(projectDir, "node_modules", ".bin", name);
const run = (name, args) => spawnSync(bin(name), args, { cwd: projectDir, encoding: "utf8" });

let lintOutput = null;
if (/\.(tsx?|mjs|js)$/.test(relative) && existsSync(bin("eslint"))) {
  const result = run("eslint", ["--fix", "--no-warn-ignored", relative]);
  if (result.status === 1) {
    lintOutput = result.stdout;
  }
}

if (existsSync(bin("prettier"))) {
  run("prettier", ["--write", "--ignore-unknown", "--log-level", "warn", relative]);
}

if (lintOutput !== null) {
  // Lint errors that --fix could not resolve: hand them back to Claude.
  process.stderr.write(`ESLint found problems in ${relative} that need fixing:\n${lintOutput}`);
  process.exit(2);
}
process.exit(0);
