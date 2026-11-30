-- Pin end (core/023_pin_until.sql).
-- Run against a backend with it applied:
--   npx supabase db query --remote=<ref> --yes -f supabase-tests/pin-until.sql
-- It changes one profile and publishes a few posts, then always rolls back by raising at the end:
-- the run passed when the error message is exactly PIN_UNTIL_TESTS_PASSED.
do $$
declare
  pid uuid;
  d uuid;
  post uuid;
  p record;
  v int;
begin
  select id into pid from public.profiles where not is_banned limit 1;
  update public.profiles set is_house = true, is_admin = true where id = pid;

  -- A pinned draft with an end: the post keeps it.
  insert into public.post_drafts (author_id, topic, content, pin, pin_until, created_by, updated_by)
    values (pid, 'general', 'day 1', true, now() + interval '1 day', 't@x', 't@x') returning id into d;
  post := public.publish_post_draft(d, 1, 't@x');
  select * into p from public.posts where id = post;
  assert p.pinned_at is not null and p.pinned_until > now(), 'the post is pinned until the end';

  -- An end without the pin, or already past, is refused.
  insert into public.post_drafts (author_id, topic, content, pin, pin_until, created_by, updated_by)
    values (pid, 'general', 'no pin', false, now() + interval '1 day', 't@x', 't@x') returning id into d;
  begin
    perform public.publish_post_draft(d, 1, 't@x');
    assert false, 'an end needs the pin';
  exception when raise_exception then
    assert sqlerrm = 'invalid_pin_until', 'no pin: ' || sqlerrm;
  end;
  update public.post_drafts set pin = true, pin_until = now() - interval '1 minute' where id = d;
  begin
    perform public.publish_post_draft(d, 1, 't@x');
    assert false, 'a past end is refused';
  exception when raise_exception then
    assert sqlerrm = 'invalid_pin_until', 'past end: ' || sqlerrm;
  end;

  -- Scheduling checks the end against the scheduled time.
  update public.post_drafts set pin_until = now() + interval '2 hours' where id = d;
  begin
    perform public.schedule_post_draft(d, 1, now() + interval '3 hours', 'UTC', 't@x');
    assert false, 'an end before the publish time is refused';
  exception when raise_exception then
    assert sqlerrm = 'invalid_pin_until', 'end before publish: ' || sqlerrm;
  end;
  v := public.schedule_post_draft(d, 1, now() + interval '1 hour', 'UTC', 't@x');
  assert v = 2, 'an end after the publish time is armed';

  -- The sweep unpins expired posts only.
  update public.posts set pinned_until = now() - interval '1 second' where id = post;
  perform public.unpin_expired_posts();
  select * into p from public.posts where id = post;
  assert p.pinned_at is null and p.pinned_until is null, 'an expired pin is cleared';

  insert into public.post_drafts (author_id, topic, content, pin, created_by, updated_by)
    values (pid, 'general', 'forever', true, 't@x', 't@x') returning id into d;
  post := public.publish_post_draft(d, 1, 't@x');
  perform public.unpin_expired_posts();
  assert (select pinned_at from public.posts where id = post) is not null, 'a pin without an end stays';

  raise exception 'PIN_UNTIL_TESTS_PASSED';
end $$;
