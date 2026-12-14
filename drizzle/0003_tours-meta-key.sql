-- The meta key "catalogue" becomes "tours" (expand step). The new code reads and writes
-- "tours"; the old row stays until a later migration deletes it, so the deployment that
-- still reads "catalogue" keeps working until the new code is live.
INSERT INTO "meta" ("key", "value", "updated_at")
SELECT 'tours', "value", "updated_at" FROM "meta" WHERE "key" = 'catalogue'
ON CONFLICT ("key") DO NOTHING;
