CREATE TABLE "stop_walks" (
	"node_id" integer NOT NULL,
	"stop_id" text NOT NULL,
	"distance_m" integer NOT NULL,
	"ascent_m" integer NOT NULL,
	"descent_m" integer NOT NULL,
	"minutes" smallint NOT NULL,
	CONSTRAINT "stop_walks_node_id_stop_id_pk" PRIMARY KEY("node_id","stop_id")
);
--> statement-breakpoint
ALTER TABLE "stop_walks" ADD CONSTRAINT "stop_walks_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stop_walks" ADD CONSTRAINT "stop_walks_stop_id_stops_id_fk" FOREIGN KEY ("stop_id") REFERENCES "public"."stops"("id") ON DELETE cascade ON UPDATE no action;