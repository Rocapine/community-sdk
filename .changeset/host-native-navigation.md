---
"@rocapine/community-ui": minor
---

Native navigation hosts. The pushed screens (`ProfileScreen`, `NotificationInboxScreen`, `BlockedMembersScreen`, `MessagesScreen`, `RequestsScreen`, `ConversationScreen`, `ExploreGroupsScreen`, `GroupDetailsScreen`, `GroupMembersScreen`) take `header?: "own" | "host"`: with `"host"` they draw no header row, no back button and no top space, and report their title, subtitle and buttons to `onHeaderChange(header: ScreenHeader)` for a native header. `CommunityUIProvider`'s `screenHeader` sets the default. `CommunityFeedScreen` takes `composeButton={false}` (no floating `+`; open the composer through `composeRequest`) and `wrapList` (wraps the feed's scroll view, e.g. in a native tab bar's scroll marker); its list now comes first in the screen's tree, before the top bar drawn over it. Without these options nothing changes.
