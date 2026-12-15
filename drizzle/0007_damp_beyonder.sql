CREATE TABLE "avalanche_days" (
	"version" integer NOT NULL,
	"day" date NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "avalanche_days_version_day_pk" PRIMARY KEY("version","day")
);
