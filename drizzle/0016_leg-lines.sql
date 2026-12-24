CREATE TABLE "leg_lines" (
	"leg_id" integer NOT NULL,
	"source" text NOT NULL,
	"line" geometry(LineStringZ, 4326) NOT NULL,
	"has_elevation" boolean NOT NULL,
	CONSTRAINT "leg_lines_leg_id_source_pk" PRIMARY KEY("leg_id","source")
);
--> statement-breakpoint
ALTER TABLE "leg_lines" ADD CONSTRAINT "leg_lines_leg_id_legs_id_fk" FOREIGN KEY ("leg_id") REFERENCES "public"."legs"("id") ON DELETE cascade ON UPDATE no action;