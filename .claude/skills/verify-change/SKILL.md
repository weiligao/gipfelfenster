---
name: verify-change
description: Verify a code change in Gipfelfenster before calling it done, committing, or opening a PR. Use after implementing a fix, feature or refactor, when asked to "check", "verify" or "test" a change, and before saying work is complete. Runs the right checks for what changed and confirms new tests actually catch the bug.
---

# Verify a change

Run every check that applies to the change and report the results with exit codes. The change is done only when all pass.

## 1. Always

```bash
npm run check; echo "check: $?"
```

It runs lint, formatting, the type check, a start of the Camptocamp import (stops at its usage message), the architecture rules, unused code, the four doc checks (Markdown, paths, wording, Mermaid) and the tests with coverage. It doesn't stop at a failure and lists the failed checks at the end. Judge by the **exit code**. To rerun one check, use its own script (`npm run lint:wording`).

Then read `docs/ROADMAP.md` against the change: what ships is deleted there, what was decided or postponed is added (AGENTS.md, "Roadmap").

Search the docs, the skills and `AGENTS.md` for what you changed, such as a command, a file, an environment variable or a limit, and correct what is no longer true. The checks notice missing files, but not outdated text.

## 2. Depending on what changed

| Changed | Also run |
|---|---|
| Pages, routes, `next.config.ts`, caching, anything in `src/server/` | `rm -rf .next && npm run build`. A build must never call a third-party API (Camptocamp, opentransportdata.swiss, MeteoSwiss, SLF, swisstopo): check the log for outgoing requests |
| UI, client-side data loading, URL/filter state | `npm run test:e2e` (builds the app itself, needs a database: AGENTS.md, "Browser tests"; first time, except in Claude Code's cloud sessions: `npx playwright install chromium`) |
| A new page | Add it to `PAGES` in `e2e/accessibility.spec.ts` (axe scan and no horizontal scroll) |
| How tours get their stops, starts and ends, waypoints, names or links | Before opening the PR, map real tours of each source it affects with the old and the new code. Put in the PR how many change, with examples, better and worse. If none change, the case may not occur in the data |
| A displayed value | It is a `Sourced<T>` with a working source link (see `docs/ARCHITECTURE.md`) |
| Database schema | `drizzle-kit generate`, review the SQL, commit it with the schema change |
| Data collected, stored, logged or sent anywhere, or fixtures from a third party | Use the `privacy-check` skill |

## 3. Prove new tests can fail

For a bug fix, run the new test once against the old code, keeping the fixed file in the session's scratchpad (`$SCRATCH` here):

```bash
cp path/to/file.ts "$SCRATCH/fixed.ts" && git show origin/main:path/to/file.ts > path/to/file.ts
npx vitest run path/to/file.test.ts      # must fail
cp "$SCRATCH/fixed.ts" path/to/file.ts   # restore
```

For browser tests, rebuild between runs (`rm -rf .next`). Also check that assertions compare against real values: an empty expected string makes `toContainText` pass trivially.

## 4. Show what changed on the page

When the change is visible on a page, take screenshots and look at them yourself: at phone and desktop width where both change, before and after where there was a before, and with a note or menu open if that is what changed. Use sample data, also for images shown only in the conversation.

**What a PR's screenshots may show**, however they are uploaded. Every image in a PR is public, and deleting it may not remove every copy. Upload only what this list allows:

- **Source:** the app running locally on sample data, never production, a preview or a real account. Confirm that it runs on sample data before taking a screenshot.
- **Pages:** any, signed in or not, as long as all data on the page is sample data and any account is made up.
- **Area:** only the page itself: no browser window, desktop, terminal or log.
- **Never:** real personal data, or working secrets such as keys, sign-in links or one-time codes, even on a test page or blacked out.
- **Check:** open every image before uploading it. If in doubt, leave it out and say in the PR that it is missing.
- **Sample data here:** the sample tours (`npm run dev:sample` or the browser tests) and the browser tests' accounts.

**In a cloud session** they can't be uploaded: show them in the conversation and write in the PR description, under "Screenshots": "Missing: cloud sessions can't upload images."

Everywhere else, put them in the PR description under "Screenshots", each with alt text that says what it shows:

```bash
gh pr create --title "…" --body-file body.md --attach before.png --attach after.png
```

`--attach` (also on `gh pr edit`) uploads the files; where the body has `![alt text](./before.png)`, that link gets the uploaded image, so before and after can stand side by side in a table. Don't commit screenshots. Without `--attach` in your `gh`, say in the PR that they are missing. Replace them when a later push changes the page.

In Claude Code's cloud sessions, `gh pr create` and `gh pr edit` are refused, so save the description (text only) with `gh api`. Start from the current text, so that nothing in it gets lost:

```bash
gh api repos/weiligao/gipfelfenster/pulls/<number> --jq .body > body.md
# edit body.md, then:
gh api -X PATCH repos/weiligao/gipfelfenster/pulls/<number> -F body=@body.md --jq .html_url
```

## 5. Report

List each check with its result. Say plainly what was **not** verified (e.g. "not tested against MeteoSwiss's live model files") instead of implying it was.
