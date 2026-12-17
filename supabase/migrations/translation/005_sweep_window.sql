-- community-sdk translation/005_sweep_window.sql (schema v1)
-- 004 still aggregated every translation row of the kind on each call, and
-- walking the items newest first instead only helps while something is
-- missing: on a caught-up backend (the normal day) the lookup probes every
-- visible item. With tens of thousands of comments that takes seconds, over
-- the 8 s PostgREST statement timeout cold, so the daily sweep fails and an
-- outage of translate-one is never retried.
--
-- Fix: walk the visible items newest first (created_at index), look up each
-- item's translations through the sweep index (a few rows per item), stop at
-- max_items, and only look at items younger than max_age_days. A daily sweep
-- passes 30 (about 10x faster on a 40k-comment test set); null or <= 0 walks the
-- whole history, for the first backfill or a locale added later (fast while
-- much is missing, since the walk stops at max_items).
-- The 3-argument version is dropped: a second overload would make PostgREST's
-- named-argument call ambiguous. A function calling with 3 arguments gets the
-- whole history, as before. Idempotent; service role only.

drop function if exists public.items_missing_translations(text, text[], int);

create or replace function public.items_missing_translations(
  kind text, target_locales text[], max_items int, max_age_days int default null
) returns table (id uuid)
language plpgsql stable security definer set search_path = public as $$
declare
  -- A bound (not an OR in the WHERE) so the created_at index stops the walk.
  since timestamptz := case when max_age_days > 0
    then now() - make_interval(days => max_age_days) else '-infinity' end;
begin
  if kind = 'post' then
    return query
      select p.id from public.posts p
      cross join lateral (
        select count(*) > 0 as has_any,
          array_agg(t.locale) filter (where t.locale not in ('source', 'attempt')) as have,
          min(t.source_locale) filter (where t.locale <> 'attempt') as src,
          bool_or(t.locale = 'attempt' and t.created_at > now() - interval '6 hours') as fresh_attempt
        from public.post_translations t where t.post_id = p.id
      ) x
      where p.status = 'visible' and p.content <> '' and p.created_at > since
        and x.fresh_attempt is not true
        and (not x.has_any or exists (
          select 1 from unnest(target_locales) l
          -- `is distinct from`: src is null when the only row is a stale
          -- attempt (a failed try), and that item must be retried.
          where split_part(l, '-', 1) is distinct from x.src
            and not (l = any (coalesce(x.have, '{}')))))
      order by p.created_at desc
      limit max_items;
  elsif kind = 'comment' then
    return query
      select c.id from public.comments c
      cross join lateral (
        select count(*) > 0 as has_any,
          array_agg(t.locale) filter (where t.locale not in ('source', 'attempt')) as have,
          min(t.source_locale) filter (where t.locale <> 'attempt') as src,
          bool_or(t.locale = 'attempt' and t.created_at > now() - interval '6 hours') as fresh_attempt
        from public.comment_translations t where t.comment_id = c.id
      ) x
      where c.status = 'visible' and c.content <> '' and c.created_at > since
        and x.fresh_attempt is not true
        and (not x.has_any or exists (
          select 1 from unnest(target_locales) l
          where split_part(l, '-', 1) is distinct from x.src
            and not (l = any (coalesce(x.have, '{}')))))
      order by c.created_at desc
      limit max_items;
  end if;
end
$$;
revoke execute on function public.items_missing_translations(text, text[], int, int) from public, anon, authenticated;
grant execute on function public.items_missing_translations(text, text[], int, int) to service_role;
