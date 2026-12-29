// Fails when a Mermaid diagram (```mermaid block) in a Markdown file doesn't
// parse, so a broken diagram is caught before GitHub shows an error box instead.
// Run with: npm run lint:mermaid (part of CI and the pre-commit hook).
//
// Mermaid expects a browser, so a minimal DOM from jsdom stands in for one. Only the
// syntax is checked, not the layout.

import { execFileSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import { JSDOM } from "jsdom";

const { window } = new JSDOM("<!DOCTYPE html><body></body>");
globalThis.window = window;
globalThis.document = window.document;
const { default: mermaid } = await import("mermaid");
mermaid.initialize({ startOnLoad: false });

// New files count before `git add`, deleted ones no longer do, as in check-doc-paths.mjs.
const docs = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "*.md"], {
  encoding: "utf8",
})
  .split("\n")
  .filter((file) => file && existsSync(file) && file !== "CHANGELOG.md");

const problems = [];
let diagrams = 0;
for (const doc of docs) {
  const lines = readFileSync(doc, "utf8").split("\n");
  let start = -1;
  let body = [];
  for (const [i, line] of lines.entries()) {
    if (start < 0 && /^\s*```mermaid\s*$/.test(line)) {
      start = i;
      body = [];
    } else if (start >= 0 && /^\s*```\s*$/.test(line)) {
      diagrams++;
      try {
        await mermaid.parse(body.join("\n"));
      } catch (err) {
        const message = String(err?.message ?? err)
          .split("\n")
          .filter((part) => part.trim())
          .join(" ");
        problems.push(`${doc}:${start + 1}: ${message}`);
      }
      start = -1;
    } else if (start >= 0) {
      body.push(line);
    }
  }
}

if (problems.length > 0) {
  // eslint-disable-next-line no-console
  console.error(`${problems.join("\n")}\n\n${problems.length} of ${diagrams} Mermaid diagram(s) don't parse.`);
  process.exit(1);
}
