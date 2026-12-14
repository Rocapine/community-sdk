-- community-sdk dms/010_last_attachment.sql
-- list_conversations() also returns the last message's attachment
-- (last_attachment_type, last_attachment_id), read from the same last-message row, so a
-- host can describe a conversation whose last message is an attachment alone (the
-- client's `describeAttachment`). Nothing else changes: dms/001's body (groups/003's
-- columns when groups is installed, visible_from, blocks), its order and its grants.
-- The return type changes, so the function is dropped and created again (a SQL body
-- isn't a tracked dependency: unread_followed_messages keeps working).
-- Requires messaging/001 and dms/001. Idempotent.

drop function if exists public.list_conversations();

do $do$
declare
  v_groups boolean := to_regclass('public.groups') is not null;
begin
  execute format($f$
    create function public.list_conversations()
    returns table (
      conversation_id uuid,
      kind text,
      last_message_at timestamptz,
      last_message_id uuid,
      last_body text,
      last_author_id uuid,
      unread int,
      notify boolean,
      role text%s,
      last_attachment_type text,
      last_attachment_id text
    )
    language sql stable security definer set search_path = public
    as $fn$
      with b as (select public.blocked_member_ids() as ids)
      select c.id, c.kind,
        case when cm.visible_from is null then c.last_message_at else lm.created_at end,
        lm.id, lm.body, lm.author_id,
        (select count(*)::int from (
           select 1 from messages m
           where m.conversation_id = c.id and m.status = 'visible' and m.author_id <> auth.uid()
             and m.created_at > coalesce(cm.last_read_at, cm.joined_at)
             and m.created_at >= coalesce(cm.visible_from, '-infinity')
             and not (m.author_id = any (b.ids))
           limit 99
         ) u),
        cm.notify, cm.role%s,
        lm.attachment_type, lm.attachment_id
      from conversation_members cm
      join conversations c on c.id = cm.conversation_id%s
      cross join b
      left join lateral (
        select m.id, m.body, m.author_id, m.created_at, m.attachment_type, m.attachment_id
        from messages m
        where m.conversation_id = c.id
          and (m.status in ('visible', 'deleted') or m.author_id = auth.uid())
          and not (m.author_id = any (b.ids))
          and m.created_at >= coalesce(cm.visible_from, '-infinity')
        order by m.created_at desc, m.id desc
        limit 1
      ) lm on true
      where cm.user_id = auth.uid() and cm.state = 'active'
      order by coalesce(case when cm.visible_from is null then c.last_message_at else lm.created_at end,
                        c.created_at) desc;
    $fn$;
  $f$,
    case when v_groups then ',
      title text,
      image_path text,
      group_status text' else '' end,
    case when v_groups then ',
        case when gv.ok then g.name end,
        case when gv.ok then g.image_path end,
        case when gv.ok then g.status end' else '' end,
    case when v_groups then '
      left join groups g on g.conversation_id = c.id
      cross join lateral (
        select g.status = ''visible'' or g.created_by = auth.uid() as ok
      ) gv' else '' end);
end;
$do$;

revoke execute on function public.list_conversations() from public, anon;
grant execute on function public.list_conversations() to authenticated;
