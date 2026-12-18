---
"@rocapine/community": patch
---

cli: `_shared/translation.ts` — a call's OpenAI timeout counts its options too (a group's description, poll labels), not only the text. A group with a short name and a long description got the 20 s base for an answer the size of its description times every target, so it timed out on every try and stayed untranslated (sweep and `translate-message` alike). Upgrade: `npx @rocapine/community upgrade`, then `supabase functions deploy` for the functions that share `_shared/` (`translate-one`, `daily-translation`, `translate-message`, `notify-comment`, `broadcast-post`). No migration.
