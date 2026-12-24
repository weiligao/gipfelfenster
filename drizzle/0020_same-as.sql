ALTER TABLE "legs" ADD COLUMN "same_as" integer;--> statement-breakpoint
ALTER TABLE "legs" ADD CONSTRAINT "legs_same_as_legs_id_fk" FOREIGN KEY ("same_as") REFERENCES "public"."legs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "legs_same_as_idx" ON "legs" USING btree ("same_as");