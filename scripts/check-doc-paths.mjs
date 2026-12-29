// Fails when the docs name a file or folder in inline code (`like/this.ts`) that
// isn't in the repository, so instructions don't keep pointing at moved files.
// Run with: npm run lint:paths (part of CI and the pre-commit hook).
//
// A reference may be shortened: `tours.ts` or `views/HomeView.tsx` is fine as long
// as some path in the repository ends with it. Only code spans that look like paths are
// checked: one word, containing a "/" or ending in a known extension. URLs (`/en`),
// globs (`*.test.ts`) and placeholders (`<branch>`) are skipped. Paths the design
// docs name before they exist are listed in PLANNED.

import { execFileSync } from "child_process";
import { existsSync, readFileSync } from "fs";

const DOCS = [
  "AGENTS.md",
  "CLAUDE.md",
  "CONTRIBUTING.md",
  "README.md",
  "SECURITY.md",
  ".github/PULL_REQUEST_TEMPLATE.md",
  ".github/ISSUE_TEMPLATE/*.md",
  ".claude/skills/*/SKILL.md",
  "docs/*.md",
];

const EXTENSIONS = /\.(ts|tsx|mjs|cjs|js|json|jsonc|ya?ml|md|css|svg|png|ico|sql|py)$/;

// Code spans that look like paths but name something else.
const NOT_PATHS = new Set([
  // Docker image of the CI database.
  "postgis/postgis",
  // A file in the uto-touren repository, named as an example.
  "rate-limit.ts",
]);

// Paths the design docs name before they exist. Remove an entry once its path is
// created: the check fails while a planned path is already in the repository.
const PLANNED = new Set(["api/search", "api/connection"]);

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).split("\n").filter(Boolean);

// New files count before `git add`, so the check works while a change is in progress. CI
// checks out only what was committed, so it still fails if the file was left out. Git also
// lists files deleted but not yet staged: they are left out.
const listFiles = (...args) =>
  git("ls-files", "--cached", "--others", "--exclude-standard", ...args).filter((file) => existsSync(file));

const files = listFiles();
const known = new Set(files);
for (const file of files) {
  const parts = file.split("/");
  for (let i = 1; i < parts.length; i++) {
    known.add(parts.slice(0, i).join("/"));
  }
}
// Every path, and every tail of it, so `mcp/tools.ts` matches src/server/mcp/tools.ts.
const tails = new Set();
for (const path of known) {
  const parts = path.split("/");
  for (let i = 0; i < parts.length; i++) {
    tails.add(parts.slice(i).join("/"));
  }
}

function isPathLike(span) {
  if (/[\s*<>…?=:@]/.test(span) || span.startsWith("/") || NOT_PATHS.has(span)) {
    return false;
  }
  return span.includes("/") || EXTENSIONS.test(span);
}

const problems = [];
for (const doc of listFiles("--", ...DOCS)) {
  const lines = readFileSync(doc, "utf8").split("\n");
  let inFence = false;
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      return;
    }
    if (inFence) {
      return;
    }
    for (const [, span] of line.matchAll(/`([^`]+)`/g)) {
      const path = span.replace(/\/$/, "");
      if (!isPathLike(span)) {
        continue;
      }
      if (PLANNED.has(span)) {
        if (tails.has(path)) {
          problems.push(`${doc}:${i + 1}: \`${span}\` exists now: remove it from PLANNED`);
        }
      } else if (!tails.has(path)) {
        problems.push(`${doc}:${i + 1}: \`${span}\` is not a file or folder in the repository`);
      }
    }
  });
}

if (problems.length > 0) {
  // eslint-disable-next-line no-console
  console.error(
    `${problems.join("\n")}\n\n${problems.length} doc reference(s) to fix. Fix the path, or add it to NOT_PATHS (not a path) or PLANNED (not built yet) in scripts/check-doc-paths.mjs.`,
  );
  process.exit(1);
}
