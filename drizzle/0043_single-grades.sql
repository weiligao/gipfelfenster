-- A grade that covered two counts as the easier one. The imports write the new grades too; until then, tours with a
-- double grade would be missing under every grade in the filter.
UPDATE "legs" SET "grade_label" = 'T2', "grade_rank" = 2 WHERE "grade_label" = 'T2–T3';--> statement-breakpoint
UPDATE "legs" SET "grade_label" = 'T4', "grade_rank" = 4 WHERE "grade_label" = 'T4–T5';--> statement-breakpoint
UPDATE "legs" SET "grade_label" = 'WT1', "grade_rank" = 1 WHERE "grade_label" = 'WT1–WT2';--> statement-breakpoint
UPDATE "legs" SET "grade_label" = 'S4', "grade_rank" = 5 WHERE "grade_label" = 'S4–S5';--> statement-breakpoint
-- The time of the last import is the key of the cached tours, which outlive a deployment.
UPDATE "meta" SET "updated_at" = "updated_at" + interval '1 second' WHERE "key" = 'tours';
