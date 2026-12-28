CREATE TABLE "route_reports" (
	"external_id" text NOT NULL,
	"activity" text NOT NULL,
	"reports" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "route_reports_external_id_activity_pk" PRIMARY KEY("external_id","activity")
);
