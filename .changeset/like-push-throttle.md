---
"@rocapine/community": patch
---

`messaging/007_like_push`: the once-a-minute limit on a message's like pushes now lives on the message (`messages.like_pushed_at`, replacing `message_likes.pushed_at`), so unliking and liking again no longer pushes the author each time, and two likes at the same moment push once (the claim locks the message's row). A backend that already applied the 0.24.0 version re-runs the file (idempotent) and may drop `message_likes.pushed_at`.
