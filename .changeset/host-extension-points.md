---
"@rocapine/community-core": minor
"@rocapine/community-ui": minor
"@rocapine/community": minor
---

Host extension points, event line attachments and attachment previews.

- ui: `ProfileScreen` takes `renderProfileExtras` (under the stats row) and `renderProfileActions` (replaces the Message / Edit row, which it receives as `defaultActions`).
- ui: `MessagesScreen` takes `renderListHeader(tab)` (on top of the conversations or groups list) and `excludeConversationIds` (left out of the list and of the tabs' unread counts).
- ui: `ConversationScreen` takes `renderBelowHeader`, `renderAboveComposer`, `headerMenuItems` (a "…" menu in the header, `ConversationMenuItem`) and `renderAuthorMeta` (group chats: above another member's run).
- ui: `beforeJoinGroup` is told which group is joined (`{ id, name }`) from Explore, the Groups home, a group card and the preview's Join bar. A gate without arguments keeps working.
- ui: `CommunityUIProvider` takes `attachmentDisplay` (`"line"`: a chat message's attachment drawn full width, with no bubble, author, likes, swipe or menu) and `describeAttachment` (the Messages row's preview when the last message carries an attachment). `renderAttachment`'s `ctx.message` names the chat message an attachment sits in.
- core: `Conversation.lastMessage.attachment`, from `list_conversations`.
- cli: `dms/010_last_attachment.sql` — `list_conversations` also returns `last_attachment_type` and `last_attachment_id` of the last message; nothing else changes. Upgrade: `npx @rocapine/community upgrade`, then `supabase db push`. Without it, `lastMessage.attachment` stays null and previews are the SDK's own.
