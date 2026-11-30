---
"@rocapine/community-ui": patch
"@rocapine/community": patch
---

- **Feed bars stay put until the member scrolls.** The feed hid its top bar (and the host's `bottomChrome`) on any scroll event, including the ones iOS sends on its own when the top inset is applied, when the feed jumps to its first post, or when the posts arrive. On a slow first load the feed could open with both bars hidden, and only a scroll brought them back. Only a drag or its fling moves them now.
- **`SegmentedTabs` corners are concentric**: the selected segment's radius is the track's radius minus the padding between them (it was `radius.sm`).
- **Faster feed**: `core/022_feed_order_index.sql` indexes the feed's order (`pinned_at desc nulls last, created_at desc`). Without it a member's feed page was built for every post before the sort kept 20, over a second past ~15k posts. Run `npx @rocapine/community upgrade`, then apply the migration.
