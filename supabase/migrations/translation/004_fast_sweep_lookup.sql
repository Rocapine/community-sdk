-- community-sdk translation/004_fast_sweep_lookup.sql (schema v1)
-- The sweep helper read the whole translations heap (every translated text) to
-- find the few items missing a locale: four correlated subqueries per visible
-- post or comment. On a backend with ~50k items x 20 locales the heap no
-- longer fits in memory, the lookup takes 10 s+, the PostgREST statement
-- timeout cancels it, and the daily sweep silently catches nothing.
--
-- Fix: a covering index per translations table holding only what the helper
-- reads (item, locale, source_locale, created_at; never the content), and the
-- helper rewritten as one grouped pass over that index (an index-only scan)
-- joined to the items. Same signature, same results as 003_skip_empty.sql.
-- Idempotent; service role only, as before.

create index if not exists post_translations_sweep_idx
  on public.post_translations (post_id, locale) include (source_locale, created_at);
create index if not exists comment_translations_sweep_idx
  on public.comment_translations (comment_id, locale) include (source_locale, created_at);

create or replace function public.items_missing_translations(
  kind text, target_locales text[], max_items int
) returns table (id uuid)
language sql stable security definer set search_path = public as $$
  select x.id from (
    select p.id, p.created_at, t.item_id is not null as has_any, t.have, t.src, t.fresh_attempt
    from public.posts p
    left join (
      select post_id as item_id,
        array_agg(locale) filter (where locale not in ('source', 'attempt')) as have,
        min(source_locale) filter (where locale <> 'attempt') as src,
        bool_or(locale = 'attempt' and created_at > now() - interval '6 hours') as fresh_attempt
      from public.post_translations group by post_id
    ) t on t.item_id = p.id
    where kind = 'post' and p.status = 'visible' and p.content <> ''
    union all
    select c.id, c.created_at, t.item_id is not null, t.have, t.src, t.fresh_attempt
    from public.comments c
    left join (
      select comment_id as item_id,
        array_agg(locale) filter (where locale not in ('source', 'attempt')) as have,
        min(source_locale) filter (where locale <> 'attempt') as src,
        bool_or(locale = 'attempt' and created_at > now() - interval '6 hours') as fresh_attempt
      from public.comment_translations group by comment_id
    ) t on t.item_id = c.id
    where kind = 'comment' and c.status = 'visible' and c.content <> ''
  ) x
  where x.fresh_attempt is not true
    and (not x.has_any
      or exists (
        select 1 from unnest(target_locales) l
        -- `is distinct from`: src is null when the only row is a stale attempt
        -- (a failed try), and that item must be retried.
        where split_part(l, '-', 1) is distinct from x.src
          and not (l = any (coalesce(x.have, '{}')))
      ))
  order by x.created_at desc
  limit max_items
$$;
revoke execute on function public.items_missing_translations(text, text[], int) from public, anon, authenticated;
grant execute on function public.items_missing_translations(text, text[], int) to service_role;
