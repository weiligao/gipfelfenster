ALTER TABLE "stops" ADD COLUMN "elevation_m" integer;--> statement-breakpoint
-- The app left these out itself until now; the next import of each source works its stops out anew.
UPDATE "nodes" SET "stop_id" = NULL, "stop_distance_m" = NULL, "next_stop_ids" = '{}'
WHERE coalesce("place_kind", "kind") IN ('summit', 'pass', 'hut') AND "stop_distance_m" > 500;
