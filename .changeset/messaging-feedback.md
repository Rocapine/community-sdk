---
"@rocapine/community-ui": patch
---

- **Readable messaging.** Group chats, DMs, the Messages page, group pages and polls now follow the type scale by intent: what you read (a message, a poll option, a group's description, empty states) is `body`; names and buttons are `label`, and nothing tappable is below `bodySmall`; secondary lines (a conversation's last message, a group row's description, the chat header's subtitle) are `bodySmall`; times, counts and member stats are `meta`, and `caption` only sits in small badges. The bubble's time and like count no longer shrink below `caption`, and the bubble's padding grew with its text.
- **`SegmentedTabs` slides**: the accent pill moves to the selected side and the labels and counts change color with it (instant with Reduce Motion).
- **Notification toggle icons**: a group chat's header shows the new `notificationsOn` icon role while its notifications are on and `notificationsOff` while they are off (defaults: `bell.and.waves.left.and.right` / `bell.slash`, Material `notifications_active` / `notifications_off`). A host passing a complete `CommunityIconSet` must add them.
- **`renderAvatar` gets `groupId`**: the group's id for a group's picture (`placement` "group"), null otherwise, so a host can give each group its own look the way members get one by `userId`.
- **"● Online" in the text color**: only the dot stays green, the words take the line's color (green text was hard to read on light surfaces).
- **Web chat**: the "…" next to a message no longer disappears when the pointer reaches it (a Pressable's hover ended when the pointer entered the bubble or the "…"), and a swipe right replies on web too: a mouse or touch drag, or a trackpad's two-finger swipe.
- French: the home's first segment reads "Fils".
