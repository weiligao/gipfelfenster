@AGENTS.md

## Claude Code

Threads of a Claude project start in the folder above the repo and don't load `.claude/settings.json`: its hooks don't run and its denied or confirmed commands go through. Keep to those rules there yourself, and run the checks by hand.

- `.claude/settings.json` lints and formats every file you edit (`eslint --fix`, then Prettier) and reports remaining lint problems back to you; fix them before moving on.
- Before you finish a turn with uncommitted changes to TypeScript in `src/`, `e2e/`, `pipelines/` or `scripts/`, a Stop hook runs the type check, the unit tests related to those changes and, for `src/`, the architecture rules (`.claude/hooks/verify-on-stop.mjs`). Fix failures or say plainly what still fails. It is a quick guard, not a replacement for the `verify-change` skill.
- Some commands are denied on purpose (reading `.env*`, production deploys, force pushes), and so are the owner's personal connectors in web sessions (`mcp__Gmail` and others). Don't work around a denial; ask the user.
- In cloud sessions, most `gh pr` commands (`create`, `edit`, `view`, `checks`) fail ("GitHub GraphQL is not available"). Use `gh api` there, for pull requests only; the `verify-change` skill has the command for a description. Everywhere else, use `gh pr` and `gh run`. Never use `gh api` to merge or to change anything else (settings, releases, workflows, branches); ask the user. A hook (`.claude/hooks/guard-gh-api.mjs`) checks this where the settings are loaded.
- Cloud sessions can't install or run `gh actions-lock`: the GitHub API there refuses every repo that isn't attached to the session, public ones too. If all the action versions a workflow uses are already under `dependencies:` in `.github/workflows/actions.lock`, edit its list under `workflows:` by hand (`[]` if it uses none); CI's "Actions lockfile" job verifies it. For a new action or version, leave the lockfile alone and say in the PR that `gh actions-lock` has to be run locally.
- Cloud sessions can't upload images to GitHub: the proxy accepts only JSON. Don't try, and don't commit or host the images elsewhere. Show the screenshots in the conversation and write in the PR description, under "Screenshots": "Missing: cloud sessions can't upload images." The owner has them added later.
- Project skills in `.claude/skills/`: use `verify-change` before calling a change done, `privacy-check` whenever a change touches data that is collected, stored, logged or sent to a third party, `add-migration` for a schema change and `add-source` for a new data source or pipeline.
