---
"@rocapine/community": minor
---

Pins can end on their own: `posts.pinned_until` and the draft's `pin_until` (copied when the draft is published, `invalid_pin_until` when it has no pin or is not after the publish time). A pg_cron job unpins expired posts every hour (`unpin_expired_posts`). Pinning or unpinning from the app clears the end. Migration `core/023_pin_until.sql`; apps need no change.
