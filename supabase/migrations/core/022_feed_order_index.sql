-- community-sdk core/022_feed_order_index.sql (schema v1)
-- The feed's order (pinned first, then newest: `pinned_at desc nulls last, created_at desc`) gets
-- its own index. Without it, a member's feed page (row-level security, and the likes, comments,
-- translations and author embedded per post) was built for every post before the sort kept 20:
-- over a second past ~15k posts. With it the scan stops at the page. Topic feeds use it too.
-- Fully idempotent.

create index if not exists posts_feed_order_idx
  on public.posts (pinned_at desc nulls last, created_at desc);
