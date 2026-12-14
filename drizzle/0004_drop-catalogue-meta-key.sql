-- Contract step of 0003: no deployed code reads the meta key "catalogue" any more.
DELETE FROM "meta" WHERE "key" = 'catalogue';
