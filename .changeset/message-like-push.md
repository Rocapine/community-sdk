---
"@rocapine/community": minor
---

Message likes push their author: new migration `messaging/007_like_push.sql` (trigger, `claim_message_like_push`, `message_likes.pushed_at`) and `notify-message` handles `{ like }` bodies — "Sender liked your message" in a group, "Liked your message" under the sender's name in a DM, with the conversation's own switches, each like once and a message's likes at most once a minute, nothing with `pushPreview: "none"`. Push copy: group replies read "Sender replied to your message"; a DM's body no longer repeats the sender (the title has it): "Sent you a message", "Replied to your message", "Liked your message" (new keys `message.groupLike`, `message.dmReply`, `message.dmLike`; `message.dmBody`'s built-in drops `{sender}`). Run `upgrade`, then redeploy `notify-message`.
