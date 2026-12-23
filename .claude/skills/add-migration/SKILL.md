---
name: add-migration
description: Change the Gipfelfenster database schema with a Drizzle Kit migration. Use when adding, changing or dropping a table, column or index in src/server/db/schema.ts, when a change needs new stored data, or when asked about migrations, expand and contract, or drizzle-kit.
---

# Add a migration

Production is migrated by `release.yml` before each deploy, while the previous version still serves. Every migration must keep that version working.

## 1. Plan expand and contract

- **Adding** (a table, a nullable column, an index): one PR.
- **Renaming, retyping, making a column required, or dropping one that code reads:** split it. Expand (add the new shape, write both), deploy, then contract (stop reading the old, drop it) in a later PR.
- **Dropping:** only once no deployed code reads or writes it. Search `src/`, `pipelines/` and `scripts/` for the column, and check that no query selects every column of the table (`db.select().from(table)`): the running version would ask for a column that's gone.

## 2. Write it

1. Edit `src/server/db/schema.ts`.
2. `npm run db:generate -- --name <what-it-does>`: writes `drizzle/<nnnn>_<name>.sql` and its snapshot.
3. Read the SQL. drizzle-kit drops the SRID of PostGIS columns: a new geometry column must say `geometry(Point, 4326)`; fix it by hand (CI checks).
4. `npx prettier --write drizzle/meta/` (the generated JSON isn't formatted).
5. Update "Data storage" in `docs/ARCHITECTURE.md` when a table or column changes meaning.

Once a migration is on `main`, never edit or regenerate it: add a new one.

## 3. Never

- `drizzle-kit push` or `npm run db:migrate` against production: both are for GitHub Actions only, and push is denied.
- Reading `.env*` to find a database URL.

## 4. Check

- `npm run test:coverage`: the PGlite tests apply every migration.
- After pushing: the `migrations` CI job (schema matches, applies from scratch) and the PR's preview database (applies to a copy of production).
- The `verify-change` skill for the rest.
