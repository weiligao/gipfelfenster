---
name: verify-change
description: Verify a code change in Gipfelfenster before calling it done, committing, or opening a PR. Use after implementing a fix, feature or refactor, when asked to "check", "verify" or "test" a change, and before saying work is complete. Runs the right checks for what changed and confirms new tests actually catch the bug.
---

# Verify a change

Pick the checks from what the change touched, run them, and report the results with exit codes. Don't say a change is done until every applicable check passes.

## 1. Always

```bash
npm run check; echo "check: $?"
```

It runs lint, formatting, the type check, a start of the Camptocamp import (stops at its usage message), the architecture rules, unused code, the four doc checks (Markdown, paths, wording, Mermaid) and the tests with coverage, without stopping at a failure, and ends with the checks that failed. Judge by the **exit code**, not the last lines of output. To rerun one check, use its own script (`npm run lint:wording`).

Then read `docs/ROADMAP.md` against the change: what ships is deleted there, what was decided or postponed is added (AGENTS.md, "Roadmap").

## 2. Depending on what changed

| Changed | Also run |
|---|---|
| Pages, routes, `next.config.ts`, caching, anything in `src/server/` | `rm -rf .next && npm run build`. A build must never call a third-party API (Camptocamp, opentransportdata.swiss, MeteoSwiss, SLF, swisstopo): check the log for outgoing requests |
| UI, client-side data loading, URL/filter state | `npm run test:e2e` (builds the app itself; first time, except in Claude Code's cloud sessions: `npx playwright install chromium`) |
| A new page | Add it to `PAGES` in `e2e/accessibility.spec.ts` (axe scan and no horizontal scroll) |
| A displayed value | It is a `Sourced<T>` with a working source link (see `docs/ARCHITECTURE.md`) |
| Database schema | `drizzle-kit generate`, review the SQL, commit it with the schema change |
| Data collected, stored, logged or sent anywhere, or fixtures from a third party | Use the `privacy-check` skill |

## 3. Prove new tests can fail

For a bug fix, a test that passes both with and without the fix proves nothing. Run the new test once against the old code, keeping the fixed file in the session's scratchpad (`$SCRATCH` here):

```bash
cp path/to/file.ts "$SCRATCH/fixed.ts" && git show origin/main:path/to/file.ts > path/to/file.ts
npx vitest run path/to/file.test.ts      # must fail
cp "$SCRATCH/fixed.ts" path/to/file.ts   # restore
```

For browser tests, rebuild between runs (`rm -rf .next`). Also check that assertions compare against real values: an empty expected string makes `toContainText` pass trivially.

## 4. Show what changed on the page

When the change is visible on a page, take screenshots and look at them yourself: at phone and desktop width where both change, before and after where there was a before, and with a note or menu open if that is what changed. Use the sample tours (`npm run dev:sample` or the browser tests), never real visitor data. The repo is public, and so is every image in a PR.

**In a cloud session, don't try to upload them:** no command there can send an image to GitHub. Show the screenshots in the conversation and write in the PR description, under "Screenshots": "Missing: cloud sessions can't upload images."

Everywhere else, put them in the PR description under "Screenshots", each with alt text that says what it shows:

```bash
gh pr create --title "…" --body-file body.md --attach before.png --attach after.png
```

`--attach` (also on `gh pr edit`) uploads the files; where the body has `![alt text](./before.png)`, that link gets the uploaded image, so before and after can stand side by side in a table. Don't commit screenshots. If your `gh` has no `--attach`, say in the PR that the screenshots are missing. When a later push changes how the page looks, replace them.

In Claude Code's cloud sessions, `gh pr create` and `gh pr edit` are refused, so save the description (text only) with `gh api`. Start from the current text, so that nothing in it gets lost:

```bash
gh api repos/weiligao/gipfelfenster/pulls/<number> --jq .body > body.md
# edit body.md, then:
gh api -X PATCH repos/weiligao/gipfelfenster/pulls/<number> -F body=@body.md --jq .html_url
```

## 5. Report

List each check with its result. Say plainly what was **not** verified (e.g. "not tested against MeteoSwiss's live model files") instead of implying it was.
