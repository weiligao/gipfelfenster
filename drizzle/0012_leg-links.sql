CREATE TABLE "leg_links" (
	"leg_id" integer NOT NULL,
	"source" text NOT NULL,
	"kind" text NOT NULL,
	"external_id" text NOT NULL,
	"url" text NOT NULL,
	CONSTRAINT "leg_links_leg_id_source_kind_external_id_pk" PRIMARY KEY("leg_id","source","kind","external_id")
);
--> statement-breakpoint
ALTER TABLE "leg_links" ADD CONSTRAINT "leg_links_leg_id_legs_id_fk" FOREIGN KEY ("leg_id") REFERENCES "public"."legs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leg_links_record_idx" ON "leg_links" USING btree ("source","kind","external_id");--> statement-breakpoint
-- Every leg so far is a Camptocamp route's: link it to its record.
INSERT INTO "leg_links" ("leg_id", "source", "kind", "external_id", "url")
SELECT "id", "source", 'route', "external_id", "url" FROM "legs";
