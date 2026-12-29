# Contributing to Gipfelfenster

Thank you for taking the time to contribute! Whether you're fixing a bug, improving accessibility, or proposing a new feature, you're welcome here.

## Table of contents

- [Code of conduct](#code-of-conduct)
- [Reporting bugs](#reporting-bugs)
- [Suggesting features](#suggesting-features)
- [Development setup](#development-setup)
- [Pull request process](#pull-request-process)
- [Commit messages](#commit-messages)
- [Code style](#code-style)
- [Testing](#testing)
- [Security vulnerabilities](#security-vulnerabilities)

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md). By participating, you agree to uphold a respectful and inclusive environment. Unacceptable behavior can be reported to the maintainer directly via GitHub.

## Reporting bugs

Before opening an issue, please:

1. Search [existing issues](https://github.com/weiligao/gipfelfenster/issues) to avoid duplicates.
2. Reproduce the problem on the latest `main` branch.

Then use the [bug report template](https://github.com/weiligao/gipfelfenster/issues/new?template=bug_report.md). A wrong value (travel time, grade, weather, avalanche danger) is a bug too: name the tour, the date and the source link shown next to the value.

## Suggesting features

Open a [GitHub Discussion](https://github.com/weiligao/gipfelfenster/discussions) for general ideas, or use the [feature request template](https://github.com/weiligao/gipfelfenster/issues/new?template=feature_request.md) to open an issue. Check [docs/ROADMAP.md](docs/ROADMAP.md) first: the idea may already be planned. Describe:

- The problem you're trying to solve.
- Your proposed solution or idea.
- Any alternatives you've considered.

## Development setup

Use Node.js 26, the version CI and production run (`.nvmrc`, `engines` in `package.json`).

```bash
git clone https://github.com/weiligao/gipfelfenster.git
cd gipfelfenster
nvm use              # or any version manager that reads .nvmrc
npm install
npm run dev:sample   # http://localhost:3000, on the sample tours
```

No local configuration is needed. `npm run dev:sample` runs the dev server on an in-memory database with the sample tours (the ones the browser tests use); its data is gone when it stops. Tests mock the database, Redis and `fetch`. To try a change with real data, open a PR: its preview deployment, once the owner approves it, runs on its own copy of the production database. Plain `npm run dev` needs a `DATABASE_URL`; the variables are described in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#environment-variables).

`npm install` also installs git hooks ([lefthook](https://lefthook.dev), configured in `lefthook.yml`): lint, format, type check, architecture rules and the docs checks on commit, tests on push. Skip them once with `--no-verify`, or turn them off on your machine with `LEFTHOOK=0`.

### Every CI check on your machine

`npm run check` needs only Node and runs the npm checks CI runs before its build. The other CI steps need more installed; with all of it, you can run everything CI runs before you push.

| CI step | Needs | Command |
|---|---|---|
| Build | Node | `npm run build` |
| Browser tests (`e2e`) | Docker with the PostGIS database from [Testing](#testing), and Chromium for Playwright (once: `npx playwright install chromium`) | `npm run e2e:db`, then `npm run test:e2e` |
| Migrations | Docker, an empty PostGIS database | `npm run db:generate` must leave `drizzle/` unchanged; `npm run e2e:db` on a new database applies every migration from scratch |
| Weather extractor tests | Python 3.14 (`pipelines/weather/extract/.python-version`) with the extractor's packages | see below |
| Actions lockfile | [GitHub CLI](https://cli.github.com) with `gh extension install github/gh-actions-lock` | `gh actions-lock --no-fix` |

The extractor's packages go in a virtual environment outside the repo, so the linters don't scan it:

```sh
python3.14 -m venv ~/.venvs/gipfelfenster-extract
~/.venvs/gipfelfenster-extract/bin/pip install --require-hashes -r pipelines/weather/extract/requirements.txt
~/.venvs/gipfelfenster-extract/bin/python -m unittest discover -s pipelines/weather/extract
```

Coding agents: see [AGENTS.md](AGENTS.md). Claude Code also picks up `CLAUDE.md` and the shared settings in `.claude/`.

### Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Production build |
| `npm run check` | Run the npm checks CI runs before its build, and list the ones that failed |
| `npm run lint` | Run ESLint |
| `npm run format` | Format with Prettier (`format:check` only checks, as CI does) |
| `npm run typecheck` | Type-check with TypeScript |
| `npm run lint:architecture` | Check layering rules (dependency-cruiser) |
| `npm run lint:unused` | Find unused files, exports and dependencies (knip) |
| `npm run lint:md` | Lint Markdown (markdownlint; `-- --fix` fixes what it can) |
| `npm run lint:paths` | Check that file paths named in the docs exist |
| `npm run lint:wording` | Check American English spellings, and "du" and "ss" in German UI text |
| `npm run lint:mermaid` | Check that Mermaid diagrams in the docs parse |
| `npm test` | Run Vitest tests |
| `npm run test:coverage` | Vitest with coverage; fails below the floors for `src/lib` and `src/server` in `vitest.config.ts` |
| `npm run test:e2e` | Browser tests with accessibility scans (Playwright; first run `npx playwright install chromium`) |
| `npm run db:generate` | Write a migration after changing `src/server/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` (production is migrated by GitHub Actions only) |
| `npm run generate-icons` | Regenerate the app icons and the README logo |
| `npm run generate-og-image` | Regenerate the link preview image (`public/og-image.png`) |

Before opening a PR, run `npm run check`, and `npm run build` when you touched pages, routes, config or data loading. CI runs lint, formatting, the docs checks, type check, architecture rules, unused code, tests with coverage, the build, the migrations against an empty database, and the browser tests.

## Pull request process

1. **Open or find an issue** for the change, or name the item in [docs/ROADMAP.md](docs/ROADMAP.md) it belongs to.
2. Create a branch (from the issue with "Create a branch", or `git switch -c <type>/<short-title>`). Fork the repo if you don't have write access.
3. Keep PRs focused. **One logical change per PR**, not unrelated fixes mixed together.
4. **Update tests** for any logic changes in `src/lib/` and `src/server/`.
5. Describe in the PR how its acceptance was checked.
6. A maintainer will review your PR. Please respond to feedback promptly or let us know if you need more time. To update a PR branch with `main`, merge rather than rebase, and don't force-push shared branches.

## Commit messages

All commits must be **signed** with a GPG or SSH key. See [GitHub's guide on signing commits](https://docs.github.com/en/authentication/managing-commit-signature-verification/signing-commits) to set this up. Branch protection blocks unsigned commits.

This project uses [release-please](https://github.com/googleapis/release-please) to automate versioning, releases, and changelog generation. It reads commit types to determine the next semantic version, so follow the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) specification:

```text
<type>(optional scope): <short summary>

[optional body]

[optional footer(s)]
```

| Type | When to use | SemVer impact |
|------|-------------|---------------|
| `fix:` | Bug fix | Patch |
| `feat:` | New feature | Minor |
| `feat!:` / `fix!:` / `<type>!:` | Breaking change (indicated by `!`) | Major |

Use the imperative mood in the summary: **"add grade filter"**, not ~~"added grade filter"~~.

**The PR title is what counts.** PRs are squash-merged, and the squash commit on `main` takes the PR's title. A check on every PR (`.github/workflows/pr-title.yml`) fails if the title doesn't start with one of the types `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore` or `revert`. To fix it, edit the title: no new push is needed. The messages of a PR's commits end up in the squash commit's body and aren't checked.

Every PR runs the checks in `.github/workflows/ci.yml`, and its migrations are applied to its own copy of the database. A Vercel preview deployment backed by that copy waits until the owner approves it in the workflow run ("Review deployments"); a PR can be merged without one. Deployments run from GitHub Actions with the Vercel CLI, not Vercel's Git integration; the GitHub environments `Production` and `Preview` require the owner's approval, and previews sit behind Vercel Authentication. After each merge, `release.yml` runs the same checks on `main` again and applies new database migrations. Merging the release PR deploys to production only when those pass and the owner approves the deployment in the workflow run. Migrations don't wait for that approval.

## Code style

Prettier and ESLint decide formatting and most style questions. In short ([AGENTS.md](AGENTS.md) has the full rules, including the layering):

- **Functional React components** with named exports (Next's `page`, `layout` and route files are the exceptions); a component's file has its name, in PascalCase.
- **`"use client"`** only where a component needs it.
- **No `any`**: TypeScript strict mode is on; **`import type`** for type-only imports; braces on every `if`.
- **Tailwind CSS** for styling.
- **UI text** in `src/lib/i18n/` (Swiss Standard German, "ss", never "ß"), never as a literal in a component.
- **Accessibility first**: keyboard support, visible focus, layouts that work at phone width (WCAG 2.2 AA).

## Testing

Unit tests use [Vitest](https://vitest.dev). Test files live next to the code they cover as `*.test.ts`.

- Add a test for every new function or non-trivial logic change; when fixing a bug, add a test that fails without the fix.
- Tests must be deterministic: fake timers for dates, mocks for the database, Redis and `fetch`.
- Code that writes to Postgres is tested against [PGlite](https://pglite.dev) with PostGIS, in memory, with the real migrations.
- Tests and builds never send requests to third-party APIs (Camptocamp, opentransportdata.swiss, MeteoSwiss, SLF, swisstopo). Use saved, anonymized fixtures, like the Camptocamp routes in `src/lib/sources/camptocamp/fixtures/`.
- Browser tests (Playwright) live in `e2e/` and run with `npm run test:e2e`. They cover desktop and phone widths and check every page with axe (WCAG 2.2 AA).
- The browser tests and `npm run dev` need a Postgres with PostGIS on your machine, filled with the sample tours (`src/server/tours/sample.ts`):

  ```sh
  docker run -d --platform linux/amd64 --name gipfelfenster-db -e POSTGRES_PASSWORD=postgres -p 5432:5432 postgis/postgis:17-3.5
  export E2E_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres
  npm run e2e:db   # applies the migrations and loads the sample; refuses any database not on this machine
  ```

  For `npm run dev`, set `DATABASE_URL` in `.env.local` to the same address.

  Without Docker, the browser tests also run on the database of `npm run dev:sample`, while that is running: `E2E_DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres npm run test:e2e`.

  The image, the one CI uses, is built for Intel only (`--platform linux/amd64`); on an Apple silicon Mac it runs under Rosetta. Any Docker-compatible runtime works: Docker Desktop, [Colima](https://github.com/abiosoft/colima) (open source; `brew install colima docker`, then `colima start --vm-type vz --vz-rosetta`) or Podman (`podman` in place of `docker`). The next time, `docker start gipfelfenster-db` starts the same database again.

## Security vulnerabilities

**Please do not open public issues for security vulnerabilities.**

Report them privately to the maintainer via [GitHub private vulnerability reporting](https://github.com/weiligao/gipfelfenster/security/advisories/new). See [SECURITY.md](SECURITY.md).
