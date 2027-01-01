-- The user the website signs in to Postgres with, written by hand (docs/ARCHITECTURE.md, "Database user"). It can only
-- read: a flaw in the site can't change a tour or a closure. The pipelines and migrations keep using the owner.

-- Without a password nobody can sign in with it: that is set by hand. Roles belong to the whole server, so another
-- database on it may have made this one.
DO $$ BEGIN
  CREATE ROLE gipfelfenster_web NOLOGIN;
EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO gipfelfenster_web;
--> statement-breakpoint
GRANT SELECT ON ALL TABLES IN SCHEMA public TO gipfelfenster_web;
--> statement-breakpoint
-- Also what later migrations add, without having to think of it.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO gipfelfenster_web;
