---
"@rocapine/community": patch
---

`notify-message`: a group message that replies to one of the recipient's messages reads "Sender replied to you" ("Sender replied to you: text" with `pushPreview: "full"`) instead of "Sender sent a message". New push copy key `message.groupReply`, built in for every locale and overridable through `COMMUNITY_PUSH_COPY`. Redeploy `notify-message` to get it.
