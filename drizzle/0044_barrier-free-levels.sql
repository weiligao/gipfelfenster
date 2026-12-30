-- The level for wheelchairs of Wanderland's barrier-free trails, which the import kept only in the record. The next
-- import writes the same.
UPDATE "legs" AS l SET "grade_original" = 'handicap-' || (r."payload"->>'TechnikE'), "same_as" = NULL
FROM "source_records" AS r
WHERE l."source" = 'wanderland' AND r."source" = l."source" AND r."kind" = 'stage' AND r."external_id" = l."external_id"
  AND r."payload"->>'Typ_TR' = 'handicap';--> statement-breakpoint
-- The time of the last import is the key of the cached tours, which outlive a deployment.
UPDATE "meta" SET "updated_at" = "updated_at" + interval '1 second' WHERE "key" = 'tours';
