ALTER TABLE "legs" ADD COLUMN "days" smallint[] DEFAULT '{1}'::smallint[] NOT NULL;--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "nearest_stop_m" integer;--> statement-breakpoint
ALTER TABLE "nodes" ADD COLUMN "place_kind" text;
