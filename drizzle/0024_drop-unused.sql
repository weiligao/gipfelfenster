-- The hidden places that only leg_route_points used; the imports since December 2026 delete them too.
DELETE FROM "nodes" WHERE "kind" = 'route-point';--> statement-breakpoint
DROP TABLE "leg_route_points" CASCADE;--> statement-breakpoint
ALTER TABLE "legs" DROP COLUMN "climb_method";
