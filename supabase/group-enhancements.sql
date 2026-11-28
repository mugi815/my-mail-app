alter table public.conversations add column if not exists avatar_path text;

create or replace function public.update_group_details(p_conversation_id uuid, p_name text, p_avatar_path text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_avatar_prefix text;
begin
  if v_user_id is null or nullif(trim(p_name), '') is null then
    raise exception 'Invalid group details';
  end if;

  v_avatar_prefix := p_conversation_id::text || '/' || v_user_id::text || '/group-avatar-';
  if p_avatar_path is not null and left(p_avatar_path, length(v_avatar_prefix)) <> v_avatar_prefix then
    raise exception 'Group avatar must be uploaded by the current user for this group';
  end if;

  update public.conversations
  set name = trim(p_name), avatar_path = p_avatar_path
  where id = p_conversation_id
    and kind = 'group'
    and created_by = v_user_id;

  if not found then
    raise exception 'Group not found or only its owner can edit group details';
  end if;
end;
$$;

create or replace function public.add_group_members(p_conversation_id uuid, p_member_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null
    or p_member_ids is null
    or cardinality(p_member_ids) = 0
    or cardinality(p_member_ids) <> (
      select count(distinct member_id)::integer
      from unnest(p_member_ids) as requested_members(member_id)
    ) then
    raise exception 'Select unique group members';
  end if;

  if not exists (
    select 1 from public.conversations
    where id = p_conversation_id
      and kind = 'group'
      and created_by = v_user_id
  ) then
    raise exception 'Only the group owner can add members';
  end if;

  if exists (
    select 1
    from unnest(p_member_ids) as requested_members(member_id)
    where member_id = v_user_id
      or not exists (
        select 1 from public.friend_requests fr
        where fr.status = 'accepted'
          and (
            (fr.requester_id = v_user_id and fr.addressee_id = requested_members.member_id)
            or (fr.requester_id = requested_members.member_id and fr.addressee_id = v_user_id)
          )
      )
  ) then
    raise exception 'All added members must be accepted friends';
  end if;

  insert into public.conversation_members(conversation_id, user_id, role)
  select p_conversation_id, member_id, 'member'
  from unnest(p_member_ids) as selected_members(member_id)
  on conflict (conversation_id, user_id) do nothing;
end;
$$;

create or replace function public.leave_group(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_next_owner uuid;
  v_kind text;
  v_created_by uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select kind, created_by into v_kind, v_created_by
  from public.conversations
  where id = p_conversation_id
  for update;

  if not found or v_kind <> 'group' or not public.is_conversation_member(p_conversation_id, v_user_id) then
    raise exception 'Group not found or user is not a member';
  end if;

  if v_created_by = v_user_id then
    select user_id into v_next_owner
    from public.conversation_members
    where conversation_id = p_conversation_id and user_id <> v_user_id
    order by joined_at, user_id
    limit 1;

    if v_next_owner is null then
      delete from public.conversations where id = p_conversation_id;
      return;
    end if;

    update public.conversations set created_by = v_next_owner where id = p_conversation_id;
    update public.conversation_members set role = 'member'
    where conversation_id = p_conversation_id and user_id = v_user_id;
    update public.conversation_members set role = 'owner'
    where conversation_id = p_conversation_id and user_id = v_next_owner;
  end if;

  delete from public.conversation_members
  where conversation_id = p_conversation_id and user_id = v_user_id;
end;
$$;

grant usage on schema public to authenticated;
grant execute on function public.update_group_details(uuid, text, text) to authenticated;
grant execute on function public.add_group_members(uuid, uuid[]) to authenticated;
grant execute on function public.leave_group(uuid) to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.conversations;
exception
  when duplicate_object then null;
end;
$$;
