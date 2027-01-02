# AGENTS.md

Gipfelfenster is a Next.js app that suggests mountain tours (hikes, alpine tours, via ferratas, rock climbs, ski and snowshoe tours, winter hikes, cross-country trails, ice climbs, cycling tours, mountain bike tours) that fit a given day, from tour data (Camptocamp), travel by Swiss public transport, weather at elevation, snow and avalanche danger, with every displayed value linked to its source.

Read the section of [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing its part: "Background jobs" for a pipeline or a source, "Data storage" for the schema, "Ratings" with `src/lib/activities.ts` for a rating or limit, "Travel times" for journeys. Read [docs/ROADMAP.md](docs/ROADMAP.md) before building something planned.

## Commands

What `package.json` doesn't tell you:

- **Run the app:** `npm run dev:sample` serves sample tours from memory, with no database (<http://localhost:3000>).
- **One test file:** `npx vitest run path/to/file.test.ts`.
- **Browser tests:** `npm run test:e2e` builds the app and needs a database: PostGIS in Docker or, without Docker, the one of a running `npm run dev:sample` (CONTRIBUTING.md, "Testing"). Don't run them against the dev server: some fail there. Once: `npx playwright install chromium` (not in Claude Code's cloud sessions).
- **Schema change:** `npm run db:generate` after editing `src/server/db/schema.ts`; review and commit the SQL. Once a migration is pushed, add a new one rather than regenerating it.
- **Done:** once the checks in `.claude/skills/verify-change/SKILL.md` pass.

## Architecture

Postgres holds durable and precomputed data (even data that expires daily, like weather or travel times), Redis short-lived answers of live calls and rate-limit counters, GitHub Actions the heavy computation; Vercel only serves.

- **`src/lib/`:** pure logic that runs anywhere, importing only `src/lib/`.
- **`src/server/`:** server-only code; every file starts with `import "server-only";`.
- **`src/app/`:** routes, pages and components; browser code fetches from API routes.
- **`pipelines/`:** jobs that run only in GitHub Actions; they write data, never the schema.
- **Sources and tours:** `sources/<source>/` knows one source's format, `tours/` doesn't depend on a source. A new source gets its own folder, `pipelines/import-<source>/` and `import-<source>.yml` workflow.

`npm run lint:architecture` enforces the imports; ARCHITECTURE "Code layers" has the details.

## Deployment, and what it rules out

The app runs on Vercel Hobby (non-commercial), deployed by GitHub Actions: previews, behind Vercel Authentication and on a Neon branch with the PR's migrations, and production (`gipfelfenster.vercel.app`, the only public deployment), each only once the owner approves it (CONTRIBUTING.md).

Write code and tests for what can happen in this setup. Add a guard, fallback or retry only for a production scenario you can name; if the code relies on such an assumption, note it in one comment.

## Rules

- **Private:** the repo is public. No real personal data, and no facts about the owner, their family or the app's users in code, tests, fixtures, logs, docs, screenshots, branch names, commits, PRs or comments. Write decisions down without who made them or a personal reason. The only exception is the owner's name as the site's author in `src/app/seo.ts`.
- **Simple solutions:** the simplest one that does the job and is easy to maintain. More complexity needs a benefit worth its cost; name it in the PR. No tool, service or shared package until something needs it; say so if a platform in use is likely to add the feature itself.
- **Ask the owner first** before adding a service, connector, stored key, allowed network address, or new estimate or rating (not sums or conversions). For an outside service, say who runs it, how old it is, what it costs, and whether data can be deleted.
- **Costs:** keep them low, but never by skipping a check or a test: tokens of agents (read only the section you need, rerun only what failed), hosting (the free plans' limits), and use (short answers of the MCP tools). Say in the PR if a change raises one.
- **Missing data:** say briefly that it is missing. Unknown never looks like zero, "none" or "fine".
- **Tests and builds stay offline:** they make no requests to third-party APIs (Camptocamp, opentransportdata.swiss, MeteoSwiss, SLF, swisstopo); mock `fetch` and use saved, anonymized fixtures.
- **Public routes that call third-party APIs** are cache-first and rate-limited.
- **Every displayed value carries its source** (`Sourced<T>`: value, source name and URL, as-of time, license, method stated/parsed/calculated); calculated values are labeled as such. A source the legal page credits needn't be named next to each value; where a table mixes sources, one as-of line per source names it.
- **The app measures and the user decides:** it never says a tour is safe, the user sets the limits, and the page shows a disclaimer.
- **Secrets live in environment variables** (ARCHITECTURE "Environment variables"); never read, print or commit `.env*` files.
- **Licenses:** credit swisstopo, MeteoSwiss, SLF and Camptocamp. Camptocamp routes are CC BY-SA; Camptocamp outings are CC BY-NC-ND, so they are shown and linked only, with no derived text or scores.
- **Privacy:** when a change affects what is collected, stored, logged or sent to a third party, use the `privacy-check` skill.
- **Schema changes** go through Drizzle Kit migrations; migrations run in GitHub Actions on `main`, never `drizzle-kit push`. Breaking changes are expand and contract: expand, deploy, contract.
- **UI text** lives in `src/lib/i18n/` (`de.ts` is the dictionary, `fr.ts`, `it.ts` and `en.ts` match its shape); the content pages write theirs inline: privacy and legal in German only, the calculations and MCP pages in a file per language, kept in step.
- **Swallowed errors while rendering:** in a `catch` that doesn't rethrow, in code that can run while a page renders, call `unstable_rethrow(err)` first.
- **Speak up:** a request can be wrong or incomplete. If there is a better way, or something is missing, say so with the reason before building it. End your final message with what cost you time and what would improve the workflow, the code or the app: at most three things, each with the smallest first step, not built in the same PR.

## Design

ARCHITECTURE "Design" lists the shared parts and their files.

- **Simple:** understated and functional; no decoration, color or animation without a purpose.
- **Consistent:** the same thing looks and works the same on every page: buttons, forms, menus, filters, sorting, grouping, titles, messages. Extend the part that exists rather than build a second one.
- **Colors, charts and icons:** only the colors in `globals.css`. Red (`alert`) is for what failed, is missing or takes something away; the main button stays blue, "cancel" neutral. Meanings differ in shape, pattern or words, never only in color, and a legend shows exactly what is drawn.
- **No jumping:** the page stays where it is when something changes. Gray out a control that is useless for the moment, and say why; leave out what can't apply here.
- **Explanations** are short and open on a click on the title they belong to. Always visible are only warnings, results, and what someone must know before they act.
- **Nothing twice:** related information stands together, and no page repeats another's. A back link leads to where somebody came from.
- **Filters:** a new one starts on "Any", so that entries without that value still show. Few, fixed choices are all visible; a list that grows opens on a click. A less common one goes under the advanced filters.

## Roadmap

Before a change with large architectural impact (the schema, access, an interface, a module others build on), check that the design can extend and scale to everything in `docs/ROADMAP.md` without a rewrite. If it can't, change it, or say in the PR what would have to be redone and why that is acceptable.

It holds only what is planned, with what a later change needs to know (numbers with their date, sources, terms). Keep it current in the same PR:

- **Shipped:** delete the item; how it works goes to ARCHITECTURE.md.
- **Decided, found, postponed or ruled out:** add it. The same for what a conversation leaves for later.

## Writing

For the website, docs, commits and PRs alike, unless marked.

- **Brief:** as short as it can be and still be clear. Say things once, and leave out what the context already shows. A link to another site names only its destination («sbb.ch», not «Auf sbb.ch»). Never shorten away a fact someone relies on: a limit, a retention time, a legal basis, a license, a safety note.
- **Up to date:** correct a doc in the same PR that makes it wrong or incomplete. The README lists every document with its topics.
- **German** (UI text): Swiss Standard German: "ss", never "ß"; Swiss usage (Velo, parkieren, Billett); dates as "Di., 15.12."; quotation marks «…»; the visitor is "du", never "Sie".
- **French and Italian** (UI text): Swiss usage, the terms of the SAC, SLF and MeteoSwiss; the visitor is "tu" in both. French has no-break spaces inside « » and before ":", ";", "?" and "!".
- **Plain language:** short sentences, one thought each, everyday words. On the website, somebody new to mountain tours must understand every text: explain a technical term where it appears. Docs may use technical terms.
- **Same words:** one thing has one name in each language, in the app, the docs and the code. Before you choose one, look in [docs/GLOSSARY.md](docs/GLOSSARY.md), then in the dictionary: «Versuche es noch einmal», not in other places «erneut» or «nochmals». Add terms that are easily confused. New variables, columns and the like are named like the word in the app. Of two equally good words, take the one the code has; if the app's word changes later, rename code only where you rewrite it anyway.
- **Correct:** read each text once more for spelling and grammar, in its language; `npm run lint:wording` catches only patterns.
- **Tone:** simple and matter-of-fact, neither chatty nor formal. Full sentences; buttons and labels may be shorter. No colloquial words, spoken short forms or jokes: «Das hat nicht funktioniert», not «Das hat nicht geklappt».
- **English:** American English, also in code and API and MCP descriptions. Identifiers, dictionary keys and URL parameters are English and ASCII only, even for Swiss concepts. Docs name UI elements in English ("show more", "advanced filters", "good / fair / poor").
- **Formatting:** titles and labels have a capital letter only on the first word, and titles no period. A list has one form throughout: full sentences or short phrases. A label at the start of an item is bold with a colon (`- **Label:** text`).
- **Slogan:** defined once, in the dictionary, and used word for word everywhere, also in the README.

## Code

Beyond what ESLint, TypeScript strict and Prettier (run on every edit) enforce:

- **React:** functional components with named exports (except Next's `page`, `layout` and route files); `"use client"` only where needed; Tailwind for styling.
- **Accessibility:** WCAG 2.2 AA: keyboard support, visible focus, ARIA only where HTML isn't enough, layouts that work at phone width. The list is the map's accessible equivalent. Every page goes into `e2e/accessibility.spec.ts`.
- **Tests:** unit tests next to the code as `*.test.ts` (Vitest), deterministic (fake timers, mocks for the database, Redis and `fetch`); browser tests in `e2e/` (Playwright, desktop and phone), with `test` and `expect` from `e2e/fixtures.ts`, which blocks third-party requests. A test fails when the behavior it covers changes: check that once by breaking the code. It tests what somebody relies on, not how the code works inside, and repeats no other test.
- **Easy to change:** each rule, limit or text lives in one place. Reuse what exists, and don't rely on how another part works inside. Merge what changes for the same reason, not what only looks alike.
- **Fast:** a page shows its content without waiting for scripts, and loads only what it needs. Heavy work runs ahead of time.

## Git

- **Before starting:** look at the open PRs and branches, as others work on the repo too.
- **Commits:** Conventional Commits, signed.
- **PRs:** one small, logical change each, from `main` unless it needs another PR, opened once the work is finished, with the template filled in and what the owner should check. The title becomes the commit on `main` that release-please reads. A draft only means "must not be merged yet".
- **Until it is merged,** whoever opened a PR fixes failing checks and conflicts, and keeps the description true.
- **Review comments:** without being asked, fix each or not, reply with what changed or why nothing did, then resolve it.
- **Branches:** update by merging `main`; never force-push a shared one.
- **Actions:** after changing a `uses:` line, run `gh actions-lock` (CONTRIBUTING.md) and commit the lockfile; in Claude Code's cloud sessions, `CLAUDE.md` says how.

## Kept in step

The files listed in [CONTRIBUTING.md](CONTRIBUTING.md), "Kept in step", are the same in the owner's other repositories. When you change one, make the same change in each of them that you have access to, and say in the PR where it is still missing.
