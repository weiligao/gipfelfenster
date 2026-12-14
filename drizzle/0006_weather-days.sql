CREATE TABLE "weather_days" (
	"version" integer NOT NULL,
	"day" date NOT NULL,
	"window" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weather_days_version_day_window_pk" PRIMARY KEY("version","day","window")
);
