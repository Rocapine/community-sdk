---
"@rocapine/community-core": patch
---

`useMessagingBadge(scope)` and `messagingBadge(…, scope)`: a `dms` or `groups` scope counts only what that header button opens, so a group message never lights a DMs-only button (and a DM never the groups one). The default `messages` scope counts everything, as before.
