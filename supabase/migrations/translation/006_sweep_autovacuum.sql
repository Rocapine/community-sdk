-- community-sdk translation/006_sweep_autovacuum.sql (schema v1)
-- The sweep lookup reads the translations through covering indexes, but an
-- index-only scan still reads the table row (with the translated text) for
-- every page the visibility map doesn't mark all-visible, and only VACUUM
-- marks them. The translations tables are append-mostly, so autovacuum runs
-- after 20% of the table has been inserted (the default insert scale factor):
-- on a large backend that is weeks of traffic. The newest pages,
-- exactly those the sweep's 30-day window reads, are then never all-visible:
-- the lookup reads the table from disk and a cold call takes 10 s+, over the
-- 8 s PostgREST statement timeout.
--
-- Fix: vacuum each translations table every 10k inserted rows, whatever its
-- size (cheap on an append-mostly table: vacuum skips all-visible pages).
-- A storage parameter only; takes a brief SHARE UPDATE EXCLUSIVE lock (reads
-- and writes continue). Idempotent. To mark the existing pages at once, run
-- `vacuum (analyze) public.post_translations, public.comment_translations;`
-- once by hand (vacuum cannot run in a migration's transaction).

alter table public.post_translations
  set (autovacuum_vacuum_insert_scale_factor = 0, autovacuum_vacuum_insert_threshold = 10000);
alter table public.comment_translations
  set (autovacuum_vacuum_insert_scale_factor = 0, autovacuum_vacuum_insert_threshold = 10000);
