---
name: add-source
description: Add a new data source to Gipfelfenster (tours, weather, snow, conditions, transport) with its client, pipeline, scheduled workflow, storage, credits and checks. Use when asked to import or use data from a new provider or API, or to add a pipeline.
---

# Add a source

The site never calls a source while it serves a page: a scheduled GitHub Actions job fetches, computes and writes to Postgres, and the site reads that. Read "Background jobs" and "Sources" in `docs/ARCHITECTURE.md` first, and the source's terms: license, rate limits, whether a key is needed, whether they allow automated use.

## 1. Code, by layer

Take an existing source as the model: SLF (`src/lib/sources/slf/`, `src/server/sources/slf/`, `src/server/avalanche/`, `pipelines/avalanche/`).

- **`src/lib/sources/<source>/`:** parsing the source's format into the app's types; pure, tested against saved fixtures in `fixtures/`.
- **`src/server/sources/<source>/`:** the client. Fetch with `getWithRetry` (`src/server/sources/http.ts`: timeout and retries), never with a bare `fetch`.
- **`src/server/<data>/`:** `run.ts` (fetch, compute, save) and `store.ts` (`saveVersion` in `src/server/db/versioned.ts` writes a new version, switches `meta.<key>` to it in one transaction and deletes older ones). Open the database connection only to read and to save, not while computing.
- **`pipelines/<data>/main.ts`:** the entry point: parses arguments, calls `run`, exits non-zero on failure.
- **Tours from a new source:** map them to `ImportedLeg` (`src/lib/tours/imported.ts`), keep the raw record in `source_records`, and link it in `leg_links`. `src/lib/tours/` stays independent of any source.

`npm run lint:architecture` enforces the layers.

## 2. Job

- `.github/workflows/<data>.yml`: a schedule, `workflow_dispatch`, `timeout-minutes`, `permissions: contents: read`, the environment `Database` with `deployment: false`, `DATABASE_URL` from secrets only in the step that writes. Copy an existing workflow. Name it `Import: <source>` for tours, `Data: <what>` for the rest: the prefix groups it in the Actions list.
- `gh actions-lock` after adding it (a workflow with no actions still needs its entry). It doesn't run in Claude Code's cloud sessions; `CLAUDE.md` says what to do there.
- `package.json`: a script for the pipeline, as the others.
- If it writes a new `meta` key: read it in `src/server/versions.ts` (it becomes part of the search's cache key) and give it a limit in `MAX_AGE_HOURS` (`src/lib/health.ts`): one missed run plus a few hours.

## 3. Data and the page

- **Stored:** a schema change goes through the `add-migration` skill.
- **Shown:** every value is a `Sourced<T>` with the source's name, URL, as-of time, license and method; calculated values say so.
- **Credited:** the legal page (`src/app/[lang]/legal/page.tsx`) and a row in ARCHITECTURE's "Sources" table (data, source, contacted by and when, access, license).
- **Privacy:** use the `privacy-check` skill; the privacy page lists who receives requests.

## 4. Tests stay offline

Mock `fetch` and use saved fixtures; anonymize them (no author names or user IDs). Test the parsing on the fixtures, the run with a mocked client and PGlite, and that a failed fetch fails the run without switching versions.

Then the `verify-change` skill.
