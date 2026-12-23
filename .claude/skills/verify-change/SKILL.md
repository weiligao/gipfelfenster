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

## 2. Depending on what changed

| Changed | Also run |
|---|---|
| Pages, routes, `next.config.ts`, caching, anything in `src/server/` | `rm -rf .next && npm run build`. A build must never call a third-party API (Camptocamp, opentransportdata.swiss, MeteoSwiss, SLF, swisstopo): check the log for outgoing requests |
| UI, client-side data loading, URL/filter state | `npm run test:e2e` (builds the app itself; first time: `npx playwright install chromium`) |
| `pipelines/weather/extract/` (Python) | `python -m unittest discover -s pipelines/weather/extract`, with its `requirements.txt` installed; CI runs it otherwise |
| A new page | Add it to `PAGES` in `e2e/accessibility.spec.ts` (axe scan and no horizontal scroll) |
| A displayed value | It is a `Sourced<T>` with a working source link (see `docs/ARCHITECTURE.md`) |
| Database schema | `drizzle-kit generate`, review the SQL, commit it with the schema change |
| Data collected, stored, logged or sent anywhere, or fixtures from a third party | Use the `privacy-check` skill |

## 3. Prove new tests can fail

For a bug fix, a test that passes both with and without the fix proves nothing. Run the new test once against the old code (save the fixed file in the session's scratchpad, check out the old version, run the test, restore). It must fail on the old code.

## 4. Report

List each check with its result. Say plainly what was **not** verified (e.g. "not tested against MeteoSwiss's live model files") instead of implying it was.
