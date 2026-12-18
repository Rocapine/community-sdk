---
"@rocapine/community": patch
---

cli: `translation/006_sweep_autovacuum.sql` — both translations tables are vacuumed every 10k inserted rows. The sweep lookup's index-only scan reads each row (with its translated text) from the table on pages the visibility map doesn't mark all-visible, and on a large append-mostly table the default autovacuum leaves the newest pages, the ones the 30-day window reads, unvacuumed for weeks: a cold lookup then went over the PostgREST statement timeout again. Upgrade: `npx @rocapine/community upgrade`, `supabase db push`, then once by hand `vacuum (analyze) public.post_translations, public.comment_translations;`. No function changed.
