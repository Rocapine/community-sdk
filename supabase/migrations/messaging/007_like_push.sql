-- community-sdk messaging/007_like_push.sql
-- A like on a member's message pushes them (notify-message, `like` body): "Sender liked
-- your message" in a group, "Liked your message" in a DM. Push only: no inbox row, no
-- badge change (a like is not an unread message).
--
-- Who gets it: the message's author, when the liker is someone else, the like still
-- exists, neither blocked the other, the author is an active member, and the
-- conversation's own switch is on (a group: its bell and push_tokens.notify_group_messages;
-- a DM: push_tokens.notify_dms). A message's likes push at most once a minute, whoever
-- likes it: messages.like_pushed_at holds the last one. It lives on the message, so
-- unliking and liking again doesn't reset it, and the update locks the message's row, so
-- two likes at the same moment push once. A like inside the minute pushes nobody.
--
-- Needs the push module, like messaging/002: a host that adds `push` after `messaging`
-- re-runs this file too. Idempotent.

alter table public.messages add column if not exists like_pushed_at timestamptz;

do $do$
begin
  if to_regclass('public.push_tokens') is null then
    raise notice 'community-sdk: push module not installed, message like pushes skipped';
    return;
  end if;

  create or replace function public.claim_message_like_push(p_message uuid, p_liker uuid)
  returns table (user_id uuid, locale text, kind text, conversation_id uuid)
  language sql volatile security definer set search_path = public
  as $fn$
    with l as (
      update messages m set like_pushed_at = now()
      where m.id = p_message and m.status = 'visible' and m.author_id <> p_liker
        and (m.like_pushed_at is null or m.like_pushed_at < now() - interval '60 seconds')
        and exists (
          select 1 from message_likes ml where ml.message_id = m.id and ml.user_id = p_liker)
      returning m.author_id, m.conversation_id
    )
    select l.author_id, p.locale, c.kind, l.conversation_id
    from l
    join conversations c on c.id = l.conversation_id
    join conversation_members cm
      on cm.conversation_id = l.conversation_id and cm.user_id = l.author_id
    left join profiles p on p.id = l.author_id
    left join push_tokens pt on pt.user_id = l.author_id
    where cm.state = 'active'
      and not exists (
        select 1 from blocks b
        where (b.blocker_id = l.author_id and b.blocked_id = p_liker)
           or (b.blocker_id = p_liker and b.blocked_id = l.author_id))
      and case
        -- notify_dms comes with the dms module: read through jsonb so this file
        -- doesn't need it.
        when c.kind = 'dm' then coalesce((to_jsonb(pt) ->> 'notify_dms')::boolean, true)
        else cm.notify and coalesce(pt.notify_group_messages, true)
      end;
  $fn$;
  revoke execute on function public.claim_message_like_push(uuid, uuid)
    from public, anon, authenticated;
  grant execute on function public.claim_message_like_push(uuid, uuid) to service_role;

  create or replace function public.notify_message_like_webhook()
  returns trigger language plpgsql security definer set search_path = public as $fn$
  begin
    -- The ids only: notify-message re-reads the like and the message.
    perform public.community_call_function('notify-message',
      jsonb_build_object('like',
        jsonb_build_object('message_id', new.message_id, 'user_id', new.user_id)));
    return new;
  end; $fn$;
  revoke execute on function public.notify_message_like_webhook() from public, anon, authenticated;

  create or replace trigger on_message_like
    after insert on public.message_likes
    for each row
    execute function public.notify_message_like_webhook();
end;
$do$;
