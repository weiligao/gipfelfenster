# AGENTS.md

Guidance for coding agents (Claude Code and others) working on Gipfelfenster: a Next.js app that suggests mountain tours (winter first: ski and snowshoe tours) that fit a given day. It combines tour data (Camptocamp), travel by Swiss public transport, weather at elevation, snow and avalanche danger, and links every displayed value to its source.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design, the sources and their licenses, and [docs/ROADMAP.md](docs/ROADMAP.md) for what comes next.

## Commands

| Task | Command |
|---|---|
| Dev server | `npm run dev:sample` (<http://localhost:3000>, sample tours in memory; plain `npm run dev` needs a `DATABASE_URL`) |
| Lint | `npm run lint` |
| Format | `npm run format` (CI runs `npm run format:check`) |
| Architecture rules | `npm run lint:architecture` |
| Unused code | `npm run lint:unused` |
| Markdown | `npm run lint:md` (markdownlint; `-- --fix` fixes what it can) |
| File paths in docs | `npm run lint:paths` (every path named in inline code must exist, or be listed as planned) |
| Wording | `npm run lint:wording` (American English spellings; "du" and "ss" in German UI text) |
| Mermaid diagrams | `npm run lint:mermaid` (every diagram in the docs must parse) |
| Type check | `npm run typecheck` |
| Tests | `npm test` (one file: `npx vitest run path/to/file.test.ts`) |
| Tests with coverage | `npm run test:coverage` (floors for `src/lib` and `src/server` in `vitest.config.ts`) |
| Production build | `npm run build` |
| Browser tests | `npm run test:e2e` (first run `npx playwright install chromium`; needs a local PostGIS loaded with `npm run e2e:db`, see CONTRIBUTING.md) |
| New migration | `npm run db:generate` (after changing `src/server/db/schema.ts`) |

Before saying a change is done, run lint, typecheck and tests; also the build when you touched pages, routes, config or data loading, and the browser tests when you touched UI.

## Architecture

Three layers, enforced by `npm run lint:architecture` (`.dependency-cruiser.cjs`):

- **`src/lib/`**: pure logic that runs anywhere. May only import `src/lib/`. Travel time per tour, criteria and scoring, grade scales, `Sourced<T>`, deep links (MeteoSwiss, geo.admin), decoding of travel-time rows, `i18n/` (UI text: `de.ts` is the dictionary, `en.ts` must match its shape).
- **`src/server/`**: server-only code. Every file starts with `import "server-only";`. Database (Drizzle), Redis cache and rate limits, clients for third-party APIs (each with a timeout and a cache), search orchestration, configuration from environment variables. Never imports `src/app/`.
- **`src/app/`**: routes, pages and components. Browser code (`components/`, `*Client.tsx`, `use*.ts` hooks) must not import `src/server/`; it fetches from API routes.
- **Sources and tours:** in `src/lib/` and `src/server/`, `sources/<source>/` holds what knows one source's format (Camptocamp, GTFS stops), `tours/` what doesn't depend on a source; `tours/` never imports `sources/` (also enforced). A new source gets its own folder, `pipelines/import-<source>/` and `import-<source>.yml` workflow.
- **`pipelines/`**: heavy jobs that run only in GitHub Actions (Camptocamp import, nightly travel times with a connection scan over the GTFS feed). They write data; they never change the database schema.

Rule of thumb: durable data → Postgres, expiring data → Redis, heavy computation → GitHub Actions, Vercel only serves.

## Deployment, and what it rules out

The app runs on Vercel (Hobby plan, non-commercial), deployed from GitHub Actions with the Vercel CLI, not Vercel's Git integration: every PR gets a preview deployment (`ci.yml`, `deploy-preview`), and production is deployed when release-please creates a release and the checks on `main` pass (`release.yml`). `VERCEL_TOKEN` is a repository secret; `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` are repository variables (`vars.*` in the workflows), the same for every environment. `VERCEL_ORG_ID` is the Vercel team ID (`team_…`), not the user ID: with the user ID, Vercel answers "Project not found". The GitHub environments `Preview` and `Production` only track deployments. Only production (`gipfelfenster.vercel.app`) is public. Every other deployment, including each PR preview, sits behind Vercel Authentication, so only the owner can open it. Each PR preview uses its own Neon branch with the PR's migrations applied, not the production database (`NEON_API_KEY` secret, `NEON_PROJECT_ID` variable; see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)).

Keep code simple: handle what can happen in production. Don't add code or tests for cases that this setup rules out. If such an assumption matters to the code, note it in one comment. Before adding a guard, fallback or retry, name the production scenario it covers; if there is none, leave it out.

## Rules

- **No requests to third-party APIs from tests or builds** (Camptocamp, opentransportdata.swiss, Open-Meteo, MeteoSwiss, SLF, swisstopo). Mock `fetch` in tests and use saved, anonymized fixtures.
- **Public routes that call third-party APIs** are cache-first and rate-limited.
- **Every displayed value carries its source** (`Sourced<T>`: value, source name and URL, as-of time, license, method stated/parsed/calculated). Calculated values are labeled as such. On the page, a source that the Impressum credits needn't be named next to its values: the weather table shows only when the forecast was made, and links MeteoSwiss's forecast where one exists.
- **The app never says a tour is safe.** It measures, the user sets the limits (avalanche danger, weather, snow), and the page shows a disclaimer.
- **Secrets only as environment variables** (the environment variables table in docs/ARCHITECTURE.md lists the names). The repo is public: no personal data in code, fixtures, logs or commit messages. One exception, on purpose: the owner's name as the site's author in the structured data (`src/app/seo.ts`), as in UtoTouren. Don't read, print or commit `.env*` files.
- **Licenses:** credit swisstopo, MeteoSwiss, SLF and Camptocamp. Camptocamp routes are CC BY-SA; Camptocamp outings are CC BY-NC-ND, so show and link them only (no derived text or scores).
- **Privacy:** when a change affects what data is collected, stored, logged or sent to a third party, use the `privacy-check` skill.
- **Database schema** changes go through Drizzle Kit migrations (`npm run db:generate`, review and commit the SQL). Never `drizzle-kit push` against production; migrations run in GitHub Actions on `main`. Breaking changes in two steps (expand, deploy, contract).
- **UI text** lives in `src/lib/i18n/` (`en.ts` with the same shape as `de.ts`), never as a literal in a component; the German-only content pages (privacy, legal, calculations) are the exception. See "Writing" for language and tone.
- **Swallowed errors during rendering:** in a `catch` that doesn't rethrow, in code that can run while a page renders, call `unstable_rethrow(err)` first.

## Writing

- **German** (UI text): Swiss Standard German spelling and grammar: "ss", never "ß"; Swiss usage where it differs from Germany's (Velo, parkieren, Billett); dates as "Di., 15.12."; quotation marks «…». Address the visitor with "du", never "Sie", including the privacy and legal pages.
- **English** (code, identifiers, comments, docs, commit messages, API descriptions, `en.ts`): American English ("color", "license", "meter", "-ize"). Identifiers, dictionary keys and URL parameters are English even for Swiss concepts, and ASCII only (ESLint `id-match`). Docs name UI elements in English ("show more", "advanced filters", "good / fair / poor"), not in their German wording.
- **Bullet lists:** when an item starts with a heading or label, put it in bold followed by a colon (`- **Label:** text`), in docs and on the content pages alike.
- `npm run lint:wording` checks what a pattern can catch: British spellings, "ß", and "Sie"/"Ihr" in German UI text.

## Code style

- Prettier formats code and config (Markdown is excluded). Don't format by hand.
- TypeScript strict, no `any`, `import type` for type-only imports, braces on every `if`.
- Functional React components with named exports (Next's `page`/`layout`/route files are the exceptions); `"use client"` only where needed.
- Tailwind for styling. Accessibility target is WCAG 2.2 AA: keyboard support, visible focus, layouts that work at phone width. The map always has the list as its accessible equivalent.
- Unit tests next to the code as `*.test.ts` (Vitest), deterministic: fake timers for dates, mocks for the database, Redis and `fetch`. When fixing a bug, add a test that fails without the fix.
- Browser tests in `e2e/` (Playwright, desktop and phone). Every page goes into `e2e/accessibility.spec.ts`.

## Git and releases

- Conventional Commits. PRs are squash-merged, so the PR title becomes the commit release-please reads. release-please runs with a token from a GitHub App (`RELEASE_APP_ID` variable, `RELEASE_APP_PRIVATE_KEY` secret), not `GITHUB_TOKEN`, so the release PR's checks start without approval.
- Commits must be signed. Never force-push to shared branches.
- Keep PRs to one logical change; describe how it was checked.
- Actions are locked in `.github/workflows/actions.lock`. After changing a `uses:` line, run `gh actions-lock` and commit the lockfile with the workflow.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
