-- Edited by hand: drizzle-kit 0.31 drops the SRID, so the position columns say 4326 here.

CREATE TABLE "itineraries" (
	"id" serial PRIMARY KEY NOT NULL,
	"activity" text NOT NULL,
	"days" smallint DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "itinerary_legs" (
	"itinerary_id" integer NOT NULL,
	"position" smallint NOT NULL,
	"day" smallint DEFAULT 1 NOT NULL,
	"leg_id" integer NOT NULL,
	"overnight_node_id" integer,
	CONSTRAINT "itinerary_legs_itinerary_id_position_pk" PRIMARY KEY("itinerary_id","position")
);
--> statement-breakpoint
CREATE TABLE "leg_access_points" (
	"leg_id" integer NOT NULL,
	"node_id" integer NOT NULL,
	CONSTRAINT "leg_access_points_leg_id_node_id_pk" PRIMARY KEY("leg_id","node_id")
);
--> statement-breakpoint
CREATE TABLE "legs" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"kind" text NOT NULL,
	"activity" text NOT NULL,
	"title" text NOT NULL,
	"lang" text NOT NULL,
	"url" text NOT NULL,
	"route_type" text NOT NULL,
	"ascent_m" integer,
	"descent_m" integer,
	"highest_point_m" integer,
	"ascent_km" double precision,
	"descent_km" double precision,
	"horizontal_km_method" text,
	"aspects" text[] DEFAULT '{}'::text[] NOT NULL,
	"grade_scale" text,
	"grade_label" text,
	"grade_original" text,
	"grade_rank" smallint,
	"duration_min" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "legs_source_external_id_activity_key" UNIQUE("source","external_id","activity")
);
--> statement-breakpoint
CREATE TABLE "meta" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "nodes" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"elevation_m" integer,
	"position" geometry(Point, 4326) NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"stop_id" text,
	"stop_distance_m" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "nodes_source_external_id_key" UNIQUE("source","external_id")
);
--> statement-breakpoint
CREATE TABLE "source_records" (
	"source" text NOT NULL,
	"kind" text NOT NULL,
	"external_id" text NOT NULL,
	"version" integer NOT NULL,
	"payload" jsonb NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL,
	"withdrawn_at" timestamp with time zone,
	CONSTRAINT "source_records_source_kind_external_id_pk" PRIMARY KEY("source","kind","external_id")
);
--> statement-breakpoint
CREATE TABLE "stops" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"position" geometry(Point, 4326) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "itinerary_legs" ADD CONSTRAINT "itinerary_legs_itinerary_id_itineraries_id_fk" FOREIGN KEY ("itinerary_id") REFERENCES "public"."itineraries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "itinerary_legs" ADD CONSTRAINT "itinerary_legs_leg_id_legs_id_fk" FOREIGN KEY ("leg_id") REFERENCES "public"."legs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "itinerary_legs" ADD CONSTRAINT "itinerary_legs_overnight_node_id_nodes_id_fk" FOREIGN KEY ("overnight_node_id") REFERENCES "public"."nodes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leg_access_points" ADD CONSTRAINT "leg_access_points_leg_id_legs_id_fk" FOREIGN KEY ("leg_id") REFERENCES "public"."legs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leg_access_points" ADD CONSTRAINT "leg_access_points_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nodes" ADD CONSTRAINT "nodes_stop_id_stops_id_fk" FOREIGN KEY ("stop_id") REFERENCES "public"."stops"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "itinerary_legs_leg_id_idx" ON "itinerary_legs" USING btree ("leg_id");--> statement-breakpoint
CREATE INDEX "leg_access_points_node_id_idx" ON "leg_access_points" USING btree ("node_id");--> statement-breakpoint
CREATE INDEX "legs_activity_grade_rank_idx" ON "legs" USING btree ("activity","grade_rank");--> statement-breakpoint
CREATE INDEX "nodes_position_idx" ON "nodes" USING gist ("position");--> statement-breakpoint
CREATE INDEX "stops_position_idx" ON "stops" USING gist ("position");