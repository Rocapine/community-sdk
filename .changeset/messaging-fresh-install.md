---
"@rocapine/community": patch
---

`messaging/002_push.sql` and `dms/002_push.sql` now apply on a database that never had `claim_message_push`. Their guard cast `'public.claim_message_push(uuid)'::regprocedure`, which Postgres evaluates even when the `to_regprocedure(...) is not null` test before it is false, so a first install stopped with `function "public.claim_message_push(uuid)" does not exist`. The guard now reads `pg_get_function_result(to_regprocedure(...))`, which is null instead. A database where these migrations already ran needs nothing; a host that vendored 0.22.0 and hasn't applied them yet should take the fixed files (`npx @rocapine/community upgrade` doesn't rewrite migrations already copied: replace the two files by hand, or copy them from this release).
