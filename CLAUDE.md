@AGENTS.md

## Claude Code

- `.claude/settings.json` lints and formats every file you edit (`eslint --fix`, then Prettier) and reports remaining lint problems back to you; fix them before moving on.
- Before you finish a turn with uncommitted changes to TypeScript in `src/`, `e2e/`, `pipelines/` or `scripts/`, a Stop hook runs the type check, the unit tests related to those changes and, for `src/`, the architecture rules (`.claude/hooks/verify-on-stop.mjs`). Fix failures or say plainly what still fails.
- Some commands are denied on purpose (reading `.env*`, production deploys, force pushes), and so are the owner's personal connectors in web sessions (`mcp__Gmail` and others). Don't work around a denial; ask the user.
- Use `gh api` only in Claude Code's cloud sessions, where most `gh pr` commands are refused, and only for pull requests: open and edit them (description, assignee, reviewers), read their checks, logs and comments, and answer review comments. Don't use it to merge or to change anything else (settings, releases, workflows, branches); ask the user. Elsewhere use `gh pr` and `gh run`. The review workflow's own `gh api` call is the one exception. `.claude/settings.json` only makes merging ask first; the rest of this rule isn't enforced.
- Project skills in `.claude/skills/`: use `verify-change` before calling a change done, `privacy-check` whenever a change touches data that is collected, stored, logged or sent to a third party, `add-migration` for a schema change and `add-source` for a new data source or pipeline.
