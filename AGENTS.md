# AGENTS.md

Gipfelfenster is a Next.js app that suggests mountain tours (hikes, alpine tours, via ferratas, rock climbs, ski and snowshoe tours, winter hikes, cross-country trails, ice climbs, cycling tours, mountain bike tours) that fit a given day, from tour data (Camptocamp), travel by Swiss public transport, weather at elevation, snow and avalanche danger, with every displayed value linked to its source.

Read the section of [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing its part: "Background jobs" for a pipeline or a source, "Data storage" for the schema, "Ratings" with `src/lib/activities.ts` for a rating or limit, "Travel times" for journeys. What comes next is in [docs/ROADMAP.md](docs/ROADMAP.md): read it before building something planned.

## Commands

The scripts are in `package.json`. What they don't tell you:

- **Run the app:** `npm run dev:sample` serves sample tours from memory, with no database (<http://localhost:3000>).
- **One test file:** `npx vitest run path/to/file.test.ts`.
- **Markdown:** `npm run lint:md -- --fix` fixes what markdownlint can; Prettier doesn't format Markdown.
- **Browser tests:** `npm run test:e2e` builds the app and needs a database: PostGIS in Docker or, without Docker, the one of a running `npm run dev:sample` (CONTRIBUTING.md, "Testing"). Don't run them against the dev server: some fail there. Once: `npx playwright install chromium`; Claude Code's cloud sessions skip the install and use their own Chromium (`playwright.config.ts`).
- **Schema change:** `npm run db:generate` after editing `src/server/db/schema.ts`; review and commit the SQL. Once a migration is pushed, add a new one rather than regenerating it.
- **Done:** a change is done when the checks in `.claude/skills/verify-change/SKILL.md` pass. `npm run check` runs the npm checks CI runs before its build.

## Architecture

Postgres holds durable and precomputed data (even data that expires daily, like weather or travel times), Redis short-lived answers of live calls and rate-limit counters, GitHub Actions the heavy computation; Vercel only serves.

- **`src/lib/`:** pure logic that runs anywhere, importing only `src/lib/`.
- **`src/server/`:** server-only code; every file starts with `import "server-only";`.
- **`src/app/`:** routes, pages and components; browser code fetches from API routes.
- **`pipelines/`:** jobs that run only in GitHub Actions; they write data, never the schema.
- **Sources and tours:** `sources/<source>/` knows one source's format, `tours/` doesn't depend on a source. A new source gets its own folder, `pipelines/import-<source>/` and `import-<source>.yml` workflow.

`npm run lint:architecture` enforces the imports; ARCHITECTURE "Code layers" has the details.

## Deployment, and what it rules out

The app runs on Vercel Hobby (non-commercial), deployed by GitHub Actions: a preview for a PR once the owner approves it (not needed for merging; all projects in the Vercel team share the plan's limit of 100 deployments a day), behind Vercel Authentication and on its own Neon branch with the PR's migrations, and production (`gipfelfenster.vercel.app`, the only public deployment) when a release-please release passes the checks on `main` and the owner approves the deployment.

Write code and tests for what can happen in this setup. Add a guard, fallback or retry only for a production scenario you can name. If such an assumption matters to the code, note it in one comment.

## Rules

- **Tests and builds stay offline:** they make no requests to third-party APIs (Camptocamp, opentransportdata.swiss, MeteoSwiss, SLF, swisstopo); mock `fetch` and use saved, anonymized fixtures.
- **Public routes that call third-party APIs** are cache-first and rate-limited.
- **Every displayed value carries its source** (`Sourced<T>`: value, source name and URL, as-of time, license, method stated/parsed/calculated); calculated values are labeled as such. A source the legal page credits needn't be named next to each value; where a table mixes sources, one as-of line per source names it.
- **The app measures and the user decides:** it never says a tour is safe, the user sets the limits, and the page shows a disclaimer.
- **Secrets live in environment variables** (ARCHITECTURE "Environment variables"); never read, print or commit `.env*` files. The repo is public: no personal data in code, fixtures, logs or commit messages, except, on purpose, the owner's name as the site's author in `src/app/seo.ts`.
- **Licenses:** credit swisstopo, MeteoSwiss, SLF and Camptocamp. Camptocamp routes are CC BY-SA; Camptocamp outings are CC BY-NC-ND, so they are shown and linked only, with no derived text or scores.
- **Privacy:** when a change affects what is collected, stored, logged or sent to a third party, use the `privacy-check` skill.
- **Schema changes** go through Drizzle Kit migrations; migrations run in GitHub Actions on `main`, never `drizzle-kit push`. Breaking changes are expand and contract: expand, deploy, contract.
- **UI text** lives in `src/lib/i18n/` (`de.ts` is the dictionary, `fr.ts`, `it.ts` and `en.ts` match its shape); the content pages write theirs inline: privacy and legal in German only, the calculations and MCP pages in a file per language, kept in step.
- **Swallowed errors while rendering:** in a `catch` that doesn't rethrow, in code that can run while a page renders, call `unstable_rethrow(err)` first.
- **Report friction:** if the repo, its docs or the environment cost you time (a misleading instruction, a check that fails for no good reason, a missing permission), end your final message to the user with what happened and the smallest fix. Don't fix it in the same PR.

## Roadmap

Before a change with large architectural impact (the schema, access, an interface, a module others build on), check the design against everything planned in `docs/ROADMAP.md`, also for later: it has to extend and scale to it without a rewrite. If it doesn't, change the design, or say in the PR what would have to be redone and why that is acceptable.

`docs/ROADMAP.md` holds only what is planned, with the decisions and findings a later change needs (numbers with their date, sources, terms). Keep it current in the same PR as the change:

- **Shipped:** delete the item; how it works goes to ARCHITECTURE.md.
- **Decided, found or postponed on the way:** add it. What is agreed for later in a conversation goes into the next PR, or into a docs PR if there is none.

## Writing

- **Brief:** keep every text, on the website and in the repo, as short as it can be and still be clear. Say things once, leave out what the context already shows, and don't lengthen a text you edit without need. A link to another site names only its destination («sbb.ch», not «Auf sbb.ch»). Never shorten away a fact someone relies on: a limit, a retention time, a legal basis, a license, a safety note.
- **Up to date:** when a change makes a doc wrong or incomplete, correct it in the same PR. The README's "Documentation" section lists every document with its topics; a new document goes in there.
- **Same wording in both repos:** see "Kept in step".
- **German** (UI text): Swiss Standard German: "ss", never "ß"; Swiss usage (Velo, parkieren, Billett); dates as "Di., 15.12."; quotation marks «…»; the visitor is "du", never "Sie", also on the privacy and legal pages.
- **French and Italian** (UI text): Swiss usage, the terms of the SAC, SLF and MeteoSwiss; the visitor is "tu" in both. French has no-break spaces inside « » and before ":", ";", "?" and "!".
- **Plain language** (UI text): somebody new to mountain tours must understand every text. Short sentences, one thought each. Use the everyday word, and explain a technical term where it appears.
- **Same words** (UI text): one thing has one name in each language, on every page, button and message, and the same one in UtoTouren for what both have. Before you choose a word, search the dictionary for the one in use: «Versuche es noch einmal», not in other places «erneut» or «nochmals».
- **Correct** (UI text): no mistakes in spelling or grammar, in any language. Read each text once more in its language before you finish; a check can't judge grammar.
- **Tone** (UI text): simple and matter-of-fact, neither chatty nor formal. Everyday words in full sentences; buttons and labels may be shorter. No colloquial words, spoken short forms or jokes:
  - «Das hat nicht funktioniert», not «Das hat nicht geklappt»
  - «{name} hat keinen Zugang mehr», not «{name} ist nicht mehr dabei»
  - «Sende ihn nur Personen, die …», not «Schick ihn nur Leuten, die …»
- **Capital letters** (UI text): a text that stands on its own starts with one, also a label or a single word in a table: «Leicht», not «leicht». In English, only the first word: “Hidden tours”, not “Hidden Tours”. Web addresses, numbers and units stay as they are.
- **English** (code, identifiers, comments, docs, commit messages, API and MCP descriptions, `en.ts`): American English. Identifiers, dictionary keys and URL parameters are English and ASCII only, even for Swiss concepts. Docs name UI elements in English ("show more", "advanced filters", "good / fair / poor").
- **Labeled bullets:** an item that starts with a label has it in bold with a colon (`- **Label:** text`), in docs and on the content pages.
- **Check:** `npm run lint:wording` catches British spellings (except in the French and Italian texts), and "ß", "Sie" and "Ihr" in German UI text. It also catches wrong quotation marks and three dots instead of "…", and "vous" and missing no-break spaces in French. Capital letters, spelling and grammar are checked by reading.

## Code

Beyond what ESLint, TypeScript strict and Prettier (run on every edit) enforce:

- **React:** functional components with named exports (Next's `page`, `layout` and route files excepted); `"use client"` only where needed; Tailwind for styling.
- **Accessibility:** WCAG 2.2 AA: keyboard support, visible focus, ARIA only where native semantics aren't enough, layouts that work at phone width. The list is the map's accessible equivalent. Every page goes into `e2e/accessibility.spec.ts`.
- **Tests:** unit tests next to the code as `*.test.ts` (Vitest), deterministic (fake timers, mocks for the database, Redis and `fetch`); browser tests in `e2e/` (Playwright, desktop and phone), with `test` and `expect` from `e2e/fixtures.ts`, which blocks third-party requests. A bug fix comes with a test that fails without it.

## Git

- **Commits:** Conventional Commits, signed.
- **PRs:** one logical change each, saying how it was checked. They are squash-merged, so the PR title is the commit release-please reads (CI checks its type). A change that is visible on a page has screenshots in the description (`.claude/skills/verify-change/SKILL.md`).
- **Opening a PR:** only once the work is finished, with the template's checklist filled in. A draft only means "must not be merged yet".
- **Until a PR is merged,** whoever opened it watches it: fix failing checks, merge `main` if there are conflicts, and keep the description and the checklist true after each push.
- **Review comments:** handle each one without being asked: fix it or not, reply with what was changed or why nothing was, and only then resolve it.
- **Independent PRs:** start each from `main`. Build one on another only when it can't work without it, and say so in its description; after the first is squash-merged, merge `main` into the second.
- **Branches:** shared branches are never force-pushed; update a PR by merging `main` into it.
- **Actions:** locked to exact commits in `.github/workflows/actions.lock` (CI checks it). After changing a `uses:` line, run `gh actions-lock` (extension: `gh extension install github/gh-actions-lock`) and commit the lockfile with the workflow. Never edit the lockfile by hand, except in Claude Code's cloud sessions as `CLAUDE.md` describes.

## Kept in step with UtoTouren

Gipfelfenster and UtoTouren (<https://github.com/weiligao/uto-touren>) share their tooling and the common parts of their pages and docs, copied by hand. When you change one of these, make the same change in the other repo, or say in the PR why not.

- **Pages with shared wording:** the privacy, legal and MCP pages, and in the dictionaries the footer, the appearance switch and the error and not-found texts. Sections that both have keep the same title, order and wording; only what is particular to one site differs.
- **The same in both:** `lefthook.yml`, `tsconfig.json`, `.github/dependabot.yml`, `.markdownlint-cli2.jsonc`, `.claude/hooks/fix-edited-file.mjs`, `.claude/hooks/verify-on-stop.mjs`, `.claude/hooks/guard-gh-api.mjs`, `scripts/check-mermaid.mjs`, `.github/workflows/claude.yml`, `.github/workflows/pr-title.yml`, `CODE_OF_CONDUCT.md`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/ISSUE_TEMPLATE/`.
- **A few lines differ, the rest is shared:** `eslint.config.mjs`, `knip.json`, `.prettierignore`, `.dependency-cruiser.cjs`, `scripts/check-doc-paths.mjs`, `scripts/check-wording.mjs`, `.github/workflows/claude-code-review.yml`.
- **Docs with shared wording:** `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `SECURITY.md`, `.claude/skills/verify-change/SKILL.md`, `.claude/skills/privacy-check/SKILL.md`. The same rule applies. `docs/ARCHITECTURE.md`, `docs/ROADMAP.md` and `README.md` are about one project each; sections that both have keep the same name, order and table columns. The introductions of `docs/ARCHITECTURE.md` and `docs/ROADMAP.md` have the same wording in [Pica](https://github.com/weiligao/pica) too. The rules "Same words", "Tone" and "Capital letters" are the same in [Pica](https://github.com/weiligao/pica) too.
- **Same purpose, written per repo:** the CI and release workflows, `/api/health` with `health.yml`.
