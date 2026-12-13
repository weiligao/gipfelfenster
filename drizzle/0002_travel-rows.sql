CREATE TABLE "travel_rows" (
	"origin" text NOT NULL,
	"service_date" date NOT NULL,
	"direction" text NOT NULL,
	"version" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "travel_rows_version_origin_service_date_direction_pk" PRIMARY KEY("version","origin","service_date","direction")
);
