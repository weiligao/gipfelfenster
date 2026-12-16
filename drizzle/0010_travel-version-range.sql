-- Rows already stored belong to their own version only. Added without NOT NULL first, so the
-- column can be filled on a table with rows.
ALTER TABLE "travel_rows" ADD COLUMN "last_version" integer;--> statement-breakpoint
UPDATE "travel_rows" SET "last_version" = "version";--> statement-breakpoint
ALTER TABLE "travel_rows" ALTER COLUMN "last_version" SET NOT NULL;
