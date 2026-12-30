#!/usr/bin/env node
/**
 * Claude Code PreToolUse hook (Bash): limit what `gh api` may change on GitHub.
 *
 * Claude's cloud sessions need `gh api`: GitHub's GraphQL API is blocked there, and with it
 * `gh pr create`, `gh pr edit` and `gh pr view`. Reading stays open. Of the requests that change
 * something, only those in ALLOWED_WRITES pass, merging needs the owner's confirmation (like
 * `gh pr merge` in .claude/settings.json), and everything else is denied.
 *
 * This guards against mistakes. It is no security boundary: a command can hide a call from it
 * (`bash -c "…"`). What a session can reach at all is decided by its GitHub token.
 */
import { readFileSync } from "node:fs";

// Method and path after `repos/{owner}/{repo}/`. `*` stands for one path segment.
const ALLOWED_WRITES = [
  "POST pulls",
  "PATCH pulls/*", // title, description
  "POST pulls/*/requested_reviewers",
  "POST pulls/*/comments",
  "POST pulls/*/comments/*/replies",
  "PATCH pulls/comments/*",
  "POST issues/*/assignees", // PRs are issues here: assignees, labels, PR-level comments
  "POST issues/*/labels",
  "POST issues/*/comments",
  "PATCH issues/comments/*",
  "POST actions/runs/*/rerun-failed-jobs",
  // Only exist in Claude's cloud sessions, in place of GraphQL.
  "POST pulls/*/ccr/ready_for_review",
  "POST pulls/*/ccr/convert_to_draft",
  "POST pulls/*/ccr/comments/*/resolve",
  "POST pulls/*/ccr/comments/*/unresolve",
];
/**
 * GraphQL, which only works outside the cloud sessions: queries, and as the only mutation resolving or
 * reopening a review thread, which REST can't do. The query has to be written out in the command.
 */
const GRAPHQL_READ = /^\s*(query\b|\{)(?![\s\S]*\b(mutation|subscription)\b)/;
const GRAPHQL_RESOLVE =
  /^\s*mutation\b\s*\w*\s*(\([^(){}]*\))?\s*\{\s*(un)?resolveReviewThread\s*\(\s*input\s*:\s*\{[^{}]*\}\s*\)\s*\{[^{}]*(\{[^{}]*\}[^{}]*)*\}\s*\}\s*$/;
const MERGES = ["PUT pulls/*/merge", "PUT pulls/*/ccr/auto_merge"];

const VALUE_FLAGS = /^(-[HqtpX]|--(header|jq|template|preview|method|cache|hostname))$/;
const FIELD_FLAGS = /^(-[fF]|--(raw-field|field|input)(=|$))/;

const matches = (patterns, request) =>
  patterns.some((pattern) => new RegExp(`^${pattern.replaceAll("*", "[^/]+")}$`).test(request));

/** Splits a shell command line into simple commands, each a list of words without quotes. */
function parseCommands(script) {
  const source = script
    .replace(/\\\n/g, " ")
    // Heredoc bodies are text, such as a PR description, not commands.
    .replace(/<<-?\s*(['"]?)(\w+)\1([^\n]*)\n(?:[\s\S]*?\n)??\s*\2(?=\n|$)/g, "$3");
  const token =
    /(\s*(?:[;|&()`\n]|\$\()\s*)|([^\S\n]+(?:#[^\n]*)?)|'([^']*)'|"((?:\\[\s\S]|[^"\\])*)"|\\([\s\S])|([\s\S])/g;
  const commands = [[]];
  let word = null;
  const endWord = () => {
    if (word !== null) {
      commands.at(-1).push(word);
    }
    word = null;
  };
  for (const [, separator, space, single, double, escaped, char] of source.matchAll(token)) {
    if (separator !== undefined) {
      endWord();
      commands.push([]);
    } else if (space !== undefined) {
      endWord();
    } else {
      word = (word ?? "") + (single ?? double ?? escaped ?? char);
      if (double?.includes("$(") || double?.includes("`")) {
        commands.unshift(...parseCommands(double)); // Substitutions run inside double quotes, too.
      }
    }
  }
  endWord();
  return commands;
}

/** The method, path and GraphQL query of a `gh api` call, given the words after `gh api`. */
function parseRequest(args) {
  let method = null;
  let endpoint = null;
  let hasFields = false;
  const queries = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const inlineMethod = /^(?:-X=?|--method=)(.+)$/.exec(arg)?.[1];
    if (inlineMethod) {
      method = inlineMethod;
    } else if (VALUE_FLAGS.test(arg)) {
      i++;
      if (arg === "-X" || arg === "--method") {
        method = args[i];
      }
    } else if (FIELD_FLAGS.test(arg)) {
      hasFields = true;
      let field = arg.replace(/^(-[fF]|--(raw-field|field|input))=?/, "");
      if (/^(-[fF]|--(raw-field|field|input))$/.test(arg)) {
        i++;
        field = args[i] ?? "";
      }
      // A body from a file (`--input`) could hold any query.
      if (field.startsWith("query=") || arg.startsWith("--input")) {
        queries.push(field.replace(/^query=/, ""));
      }
    } else if (!arg.startsWith("-")) {
      endpoint ??= arg;
    }
  }
  const path = (endpoint ?? "")
    .replace(/^https:\/\/api\.github\.com/, "")
    .replace(/^\//, "")
    .replace(/\?.*$/, "")
    .replace(/^repos\/[^/]+\/[^/]+\//, "");
  return { method: (method ?? (hasFields ? "POST" : "GET")).toUpperCase(), path, queries };
}

let command;
try {
  command = JSON.parse(readFileSync(0, "utf8")).tool_input?.command;
} catch {
  process.exit(0); // Not a payload we understand; never get in the way.
}

let decision = null;
for (const words of parseCommands(command ?? "")) {
  const start = words.findIndex((word, i) => /^(.*\/)?gh$/.test(word) && words[i + 1] === "api");
  if (start === -1) {
    continue;
  }
  const { method, path, queries } = parseRequest(words.slice(start + 2));
  const request = `${method} ${path}`;
  if (method === "GET" || method === "HEAD" || matches(ALLOWED_WRITES, request)) {
    continue;
  }
  if (path === "graphql" && queries.length === 1 && [GRAPHQL_READ, GRAPHQL_RESOLVE].some((re) => re.test(queries[0]))) {
    continue;
  }
  if (matches(MERGES, request)) {
    decision ??= { permissionDecision: "ask", permissionDecisionReason: "Merging needs the owner's confirmation." };
    continue;
  }
  decision = {
    permissionDecision: "deny",
    permissionDecisionReason:
      `\`gh api\` may not send "${request}" in this repo: only reading and working on pull requests are allowed ` +
      "(ALLOWED_WRITES in .claude/hooks/guard-gh-api.mjs). Don't work around this; ask the user instead.",
  };
  break;
}
if (decision) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", ...decision } }));
}
