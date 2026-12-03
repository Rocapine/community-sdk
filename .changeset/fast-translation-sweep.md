---
"@rocapine/community": patch
---

cli: `translation/004_fast_sweep_lookup.sql` — the daily translation sweep's lookup (`items_missing_translations`) now reads covering indexes in one grouped pass instead of the whole translations heap. On a large backend (~50k posts and comments) the old lookup took 10 s+, hit the PostgREST statement timeout, and the sweep silently retried nothing (`failed: 2`). Same signature and results. Upgrade: `npx @rocapine/community upgrade`, then `supabase db push` (builds two indexes; writes to the translations tables wait a few seconds).
