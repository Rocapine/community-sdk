-- community-sdk core/023_pin_until.sql (schema v1)
-- A pin can end on its own: posts.pinned_until (null = pinned until someone unpins it) and the
-- draft's pin_until, which publish_post_draft copies. unpin_expired_posts clears expired pins; pg_cron
-- runs it every hour, so a pin ends up to an hour late (round the end to the hour to make it exact).
-- Pinning or unpinning from the app clears the end. Clients need no change: feeds still order by
-- pinned_at. Requires core/015 and core/020. Fully idempotent.

alter table public.posts add column if not exists pinned_until timestamptz;
alter table public.post_drafts add column if not exists pin_until timestamptz;

-- Same as core/012, plus: a pin from the app has no end.
create or replace function public.set_post_pinned(p_post_id uuid, p_pinned boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.current_user_admin() then
    raise exception 'only admins pin posts' using errcode = '42501';
  end if;
  update posts set pinned_at = case when p_pinned then now() end, pinned_until = null where id = p_post_id;
end;
$$;

revoke execute on function public.set_post_pinned(uuid, boolean) from public, anon;
grant execute on function public.set_post_pinned(uuid, boolean) to authenticated;

-- Same as core/020, plus invalid_pin_until: an end needs the pin, and must come after the moment the
-- post goes out (p_at for a scheduled draft, now otherwise).
create or replace function public.check_post_draft(d post_drafts, p_at timestamptz default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  author profiles;
  n int;
  min_n int := 2;
  max_n int := 4;
  max_len int := 60;
begin
  select * into author from profiles where id = d.author_id;
  if not found or not author.is_house then raise exception 'not_a_team_account'; end if;
  if author.is_banned then raise exception 'author_banned'; end if;
  if (d.pin or d.notify) and not author.is_admin then raise exception 'not_admin'; end if;
  if d.pin_until is not null and (not d.pin or d.pin_until <= coalesce(p_at, now())) then
    raise exception 'invalid_pin_until';
  end if;

  -- Like posts_content_check: text is optional when there is an image.
  if char_length(d.content) > 2000 or (char_length(d.content) = 0 and d.image_path is null) then
    raise exception 'invalid_content';
  end if;
  -- Mirrors posts_image_check and posts_image_path_format (images/001). The image lives
  -- in the author's storage folder; the dashboard moves it when the author changes.
  if d.image_path is not null and (coalesce(d.image_width, 0) <= 0 or coalesce(d.image_height, 0) <= 0
    or d.image_path !~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]+\.jpg$'
    or split_part(d.image_path, '/', 1) <> d.author_id::text) then
    raise exception 'invalid_image';
  end if;
  n := coalesce(array_length(d.poll_options, 1), 0);
  if d.poll_options is not null and to_regprocedure('public.poll_limits()') is not null then
    select l.min_options, l.max_options, l.option_max_length into min_n, max_n, max_len
      from public.poll_limits() l;
  end if;
  if d.poll_options is not null and (n not between min_n and max_n
    or exists (select 1 from unnest(d.poll_options) l where coalesce(char_length(l), 0) not between 1 and max_len)) then
    raise exception 'invalid_poll';
  end if;
  -- Mirrors posts_attachment_check (attachments/001); coalesce because a null check result would pass.
  if d.attachment is not null and not coalesce(jsonb_typeof(d.attachment) = 'object'
    and d.attachment ? 'type' and d.attachment ? 'id'
    and jsonb_typeof(d.attachment -> 'type') = 'string' and jsonb_typeof(d.attachment -> 'id') = 'string'
    and octet_length(d.attachment::text) <= 512, false) then
    raise exception 'invalid_attachment';
  end if;
  if (d.image_path is not null)::int + (d.poll_options is not null)::int + (d.attachment is not null)::int > 1 then
    raise exception 'one_extra_only';
  end if;
  -- Topic rules live in the dashboard; here a draft only needs one, so the cron never posts without it.
  if d.topic is null then raise exception 'invalid_topic'; end if;
  perform check_post_draft_window(d, p_at);
end;
$$;

revoke execute on function public.check_post_draft(post_drafts, timestamptz) from public, anon, authenticated;

-- Same as core/015, plus pinned_until from the draft's pin_until.
create or replace function public.publish_post_draft(p_draft_id uuid, p_version int, p_actor text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  d post_drafts;
  new_id uuid;
  n int;
  i int;
begin
  select * into d from post_drafts where id = p_draft_id for update;
  if not found then raise exception 'draft_not_found'; end if;
  if d.version is distinct from p_version then raise exception 'draft_changed'; end if;

  perform check_post_draft(d);
  n := coalesce(array_length(d.poll_options, 1), 0);

  -- The image goes in the insert itself: an image-only post needs it to pass posts_content_check.
  if d.image_path is not null then
    insert into posts (author_id, topic, content, status, moderated_at, broadcast_requested, pinned_at, pinned_until,
                       image_path, image_width, image_height)
      values (d.author_id, d.topic, d.content, 'visible', now(), d.notify, case when d.pin then now() end,
              case when d.pin then d.pin_until end, d.image_path, d.image_width, d.image_height)
      returning id into new_id;
  else
    insert into posts (author_id, topic, content, status, moderated_at, broadcast_requested, pinned_at, pinned_until)
      values (d.author_id, d.topic, d.content, 'visible', now(), d.notify, case when d.pin then now() end,
              case when d.pin then d.pin_until end)
      returning id into new_id;
  end if;
  if d.attachment is not null then
    update posts set attachment = d.attachment where id = new_id;
  end if;
  for i in 1..n loop
    insert into poll_options (post_id, idx, label) values (new_id, i - 1, d.poll_options[i]);
  end loop;

  delete from post_drafts where id = d.id;
  insert into moderation_actions (actor_email, action, target_post_id, target_user_id)
    values (p_actor, 'publish_post', new_id, d.author_id);
  return new_id;
end;
$$;

revoke execute on function public.publish_post_draft(uuid, int, text) from public, anon, authenticated;
grant execute on function public.publish_post_draft(uuid, int, text) to service_role;

-- Unpins the posts whose pinned_until has passed and returns how many. Run by pg_cron every hour.
create or replace function public.unpin_expired_posts()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  update posts set pinned_at = null, pinned_until = null
    where pinned_at is not null and pinned_until <= now();
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.unpin_expired_posts() from public, anon, authenticated, service_role;

do $$
begin
  perform cron.schedule('posts-unpin-expired', '0 * * * *', $cron$ select public.unpin_expired_posts(); $cron$);
exception when others then
  if sqlerrm like '%already exists%' then
    raise notice 'cron job posts-unpin-expired already scheduled, skipping';
  else
    raise;
  end if;
end;
$$;
