ALTER TABLE "nodes" ADD COLUMN "untimed_stop_id" text;--> statement-breakpoint
ALTER TABLE "stops" ADD COLUMN "has_timetable" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_untimed_stop_id_stops_id_fk" FOREIGN KEY ("untimed_stop_id") REFERENCES "public"."stops"("id") ON DELETE set null ON UPDATE no action;