# Contributing to Gipfelfenster

## Development setup

Use Node.js 26 (`.nvmrc`, `engines` in `package.json`).

```bash
git clone https://github.com/weiligao/gipfelfenster.git
cd gipfelfenster
nvm use
npm install
cp .env.example .env.local   # fill in your own values; never commit them
npm run dev                  # http://localhost:3000
```

`npm install` also installs git hooks ([lefthook](https://lefthook.dev), `lefthook.yml`): lint, format, type check and architecture rules on commit, tests on push. Skip them once with `--no-verify`, or turn them off with `LEFTHOOK=0`.

Coding agents: see [AGENTS.md](AGENTS.md).

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run format` | Prettier (`format:check` only checks, as CI does) |
| `npm run typecheck` | TypeScript |
| `npm run lint:architecture` | Layering rules (dependency-cruiser) |
| `npm run lint:unused` | Unused files, exports and dependencies (knip) |
| `npm run lint:md` | Markdown (markdownlint; `-- --fix` fixes what it can) |
| `npm run lint:paths` | File paths named in the docs exist (`scripts/check-doc-paths.mjs`) |
| `npm run lint:mermaid` | Mermaid diagrams in the docs parse (`scripts/check-mermaid.mjs`) |
| `npm test` | Unit tests (Vitest) |
| `npm run test:coverage` | Unit tests with coverage floors for `src/lib` and `src/server` |
| `npm run test:e2e` | Browser tests with accessibility scans (Playwright; first run `npx playwright install chromium`) |

## Pull requests

- One logical change per PR, linked to its increment in [docs/ROADMAP.md](docs/ROADMAP.md).
- PRs are squash-merged, so the **PR title** becomes the commit message. It must follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `chore:` …); CI checks it, and release-please reads it to pick the next version.
- Commits must be signed. Don't force-push shared branches; to update a PR branch with `main`, merge rather than rebase.
- Describe in the PR how the increment's acceptance was checked.

## Code style

Prettier and ESLint decide formatting and most style questions. See [AGENTS.md](AGENTS.md) for the layering and data rules.
