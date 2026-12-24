CREATE TABLE "leg_route_points" (
	"leg_id" integer NOT NULL,
	"node_id" integer NOT NULL,
	CONSTRAINT "leg_route_points_leg_id_node_id_pk" PRIMARY KEY("leg_id","node_id")
);
--> statement-breakpoint
ALTER TABLE "leg_route_points" ADD CONSTRAINT "leg_route_points_leg_id_legs_id_fk" FOREIGN KEY ("leg_id") REFERENCES "public"."legs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leg_route_points" ADD CONSTRAINT "leg_route_points_node_id_nodes_id_fk" FOREIGN KEY ("node_id") REFERENCES "public"."nodes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leg_route_points_node_id_idx" ON "leg_route_points" USING btree ("node_id");