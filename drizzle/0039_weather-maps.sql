CREATE TABLE "weather_maps" (
	"version" integer NOT NULL,
	"day" date NOT NULL,
	"half" text NOT NULL,
	"layer" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "weather_maps_version_day_half_layer_pk" PRIMARY KEY("version","day","half","layer")
);
