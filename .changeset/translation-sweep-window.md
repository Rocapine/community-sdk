---
"@rocapine/community": patch
---

cli: `translation/005_sweep_window.sql` and `daily-translation` — the daily translation sweep only looks at the last 30 days (`COMMUNITY_TRANSLATION_SWEEP_DAYS`, `0` = whole history; or `{"maxAgeDays": 0}` in a run's body for a first backfill or a locale added later). On a caught-up backend the lookup probed every visible item: seconds at tens of thousands of comments, over the PostgREST statement timeout cold, so the sweep silently retried nothing after a `translate-one` outage. A 30-day window reads about a tenth of that. `items_missing_translations` gains `max_age_days int default null` (the 3-argument version is dropped; a 3-argument call still works and reads the whole history). A failed lookup now posts its own Slack `ERROR` and is listed in the response's `lookupErrors`, instead of counting as one failed item. Upgrade: `npx @rocapine/community upgrade`, `supabase db push`, then `supabase functions deploy daily-translation`.
