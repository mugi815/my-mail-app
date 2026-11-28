create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique,
  display_name text not null,
  avatar_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('dm', 'group')),
  avatar_path text,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.conversations add column if not exists avatar_path text;

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '',
  linkify_urls boolean not null default true,
  attachments jsonb not null default '[]'::jsonb,
  reply_to uuid references public.messages(id) on delete set null,
  withdrawn boolean not null default false,
  created_at timestamptz not null default now(),
  check (jsonb_typeof(attachments) = 'array'),
  check (withdrawn or length(body) > 0 or jsonb_array_length(attachments) > 0)
);

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (length(emoji) <= 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

alter table public.messages add column if not exists sticker jsonb;

create index if not exists friend_requests_addressee_status_idx
  on public.friend_requests(addressee_id, status);
create index if not exists conversation_members_user_idx
  on public.conversation_members(user_id, conversation_id);
create index if not exists messages_conversation_created_idx
  on public.messages(conversation_id, created_at);

create or replace function public.is_conversation_member(p_conversation_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_members cm
    where cm.conversation_id = p_conversation_id
      and cm.user_id = p_user_id
  );
$$;

create or replace function public.create_conversation(p_name text, p_kind text, p_member_ids uuid[])
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conversation_id uuid;
  v_user_id uuid := auth.uid();
  v_member_id uuid;
begin
  if v_user_id is null or p_kind not in ('dm', 'group') or nullif(trim(p_name), '') is null then
    raise exception 'Invalid conversation details';
  end if;
  if p_member_ids is null or cardinality(p_member_ids) = 0 then
    raise exception 'Select at least one friend';
  end if;
  if cardinality(p_member_ids) <> (
    select count(distinct member_id)::integer
    from unnest(p_member_ids) as requested_members(member_id)
  ) then
    raise exception 'Conversation members must be unique';
  end if;
  if p_kind = 'dm' and cardinality(p_member_ids) <> 1 then
    raise exception 'A direct chat must have one friend';
  end if;
  if p_kind = 'group' and cardinality(p_member_ids) < 2 then
    raise exception 'A group needs at least two friends';
  end if;

  foreach v_member_id in array p_member_ids loop
    if v_member_id = v_user_id or not exists (
      select 1 from public.friend_requests fr
      where fr.status = 'accepted'
        and (
          (fr.requester_id = v_user_id and fr.addressee_id = v_member_id)
          or (fr.requester_id = v_member_id and fr.addressee_id = v_user_id)
        )
    ) then
      raise exception 'All conversation members must be accepted friends';
    end if;
  end loop;

  insert into public.conversations(name, kind, created_by)
  values (trim(p_name), p_kind, v_user_id)
  returning id into v_conversation_id;

  insert into public.conversation_members(conversation_id, user_id, role)
  values (v_conversation_id, v_user_id, 'owner');

  insert into public.conversation_members(conversation_id, user_id, role)
  select v_conversation_id, member_id, 'member'
  from unnest(p_member_ids) as selected_members(member_id)
  on conflict do nothing;

  return v_conversation_id;
end;
$$;

create or replace function public.respond_to_friend_request(p_request_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.friend_requests
  set status = case when p_accept then 'accepted' else 'declined' end,
      updated_at = now()
  where id = p_request_id
    and addressee_id = auth.uid()
    and status = 'pending';

  if not found then
    raise exception 'Friend request not found or already handled';
  end if;
end;
$$;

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

alter table public.profiles enable row level security;
alter table public.friend_requests enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_reactions enable row level security;

create policy "Profiles are visible to signed-in users"
  on public.profiles for select to authenticated using (true);
create policy "Users create their own profile"
  on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "Users update their own profile"
  on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "Request participants can read requests"
  on public.friend_requests for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());
create policy "Users can send friend requests"
  on public.friend_requests for insert to authenticated
  with check (requester_id = auth.uid() and addressee_id <> auth.uid() and status = 'pending');
create policy "Participants can remove requests"
  on public.friend_requests for delete to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

create policy "Members can read conversations"
  on public.conversations for select to authenticated
  using (public.is_conversation_member(id));
create policy "Signed-in users can create conversations"
  on public.conversations for insert to authenticated
  with check (created_by = auth.uid());

create policy "Members can read membership"
  on public.conversation_members for select to authenticated
  using (public.is_conversation_member(conversation_id));

create policy "Members can read messages"
  on public.messages for select to authenticated
  using (public.is_conversation_member(conversation_id));
create policy "Members can send messages as themselves"
  on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_conversation_member(conversation_id));
create policy "Senders can update their own messages"
  on public.messages for update to authenticated
  using (sender_id = auth.uid() and public.is_conversation_member(conversation_id))
  with check (sender_id = auth.uid() and public.is_conversation_member(conversation_id));
create policy "Senders can delete their own messages"
  on public.messages for delete to authenticated
  using (sender_id = auth.uid() and public.is_conversation_member(conversation_id));

create policy "Members can read message reactions"
  on public.message_reactions for select to authenticated
  using (exists (
    select 1 from public.messages m
    where m.id = message_reactions.message_id
      and public.is_conversation_member(m.conversation_id)
  ));
create policy "Members can react as themselves"
  on public.message_reactions for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.messages m
      where m.id = message_reactions.message_id
        and public.is_conversation_member(m.conversation_id)
    )
  );
create policy "Users can remove their own reactions"
  on public.message_reactions for delete to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1 from public.messages m
      where m.id = message_reactions.message_id
        and public.is_conversation_member(m.conversation_id)
    )
  );

grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert on public.friend_requests to authenticated;
grant select on public.conversations, public.conversation_members to authenticated;
grant select, insert, update, delete on public.messages to authenticated;
grant select, insert, delete on public.message_reactions to authenticated;

grant execute on function public.create_conversation(text, text, uuid[]) to authenticated;
grant execute on function public.respond_to_friend_request(uuid, boolean) to authenticated;
grant execute on function public.is_conversation_member(uuid, uuid) to authenticated;
grant execute on function public.update_group_details(uuid, text, text) to authenticated;
grant execute on function public.add_group_members(uuid, uuid[]) to authenticated;
grant execute on function public.leave_group(uuid) to authenticated;

insert into storage.buckets(id, name, public, file_size_limit)
values ('chat-files', 'chat-files', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;

create policy "Signed-in users can view profile images"
  on storage.objects for select to authenticated
  using (bucket_id = 'chat-files' and name like 'profiles/%');
create policy "Users can upload their own profile image"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-files'
    and split_part(name, '/', 1) = 'profiles'
    and split_part(name, '/', 2) = auth.uid()::text
  );
create policy "Users can update their own profile image"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'chat-files'
    and split_part(name, '/', 1) = 'profiles'
    and split_part(name, '/', 2) = auth.uid()::text
  )
  with check (
    bucket_id = 'chat-files'
    and split_part(name, '/', 1) = 'profiles'
    and split_part(name, '/', 2) = auth.uid()::text
  );
create policy "Conversation members can read attachments"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'chat-files'
    and split_part(name, '/', 1) ~ '^[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$'
    and public.is_conversation_member(split_part(name, '/', 1)::uuid)
  );
create policy "Members can upload conversation attachments"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat-files'
    and split_part(name, '/', 1) ~ '^[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$'
    and public.is_conversation_member(split_part(name, '/', 1)::uuid)
    and split_part(name, '/', 2) = auth.uid()::text
  );
create policy "Owners can remove their uploaded attachments"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'chat-files'
    and split_part(name, '/', 1) ~ '^[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$'
    and public.is_conversation_member(split_part(name, '/', 1)::uuid)
    and split_part(name, '/', 2) = auth.uid()::text
  );

do $$
begin
  alter publication supabase_realtime add table public.friend_requests;
  alter publication supabase_realtime add table public.conversations;
  alter publication supabase_realtime add table public.conversation_members;
  alter publication supabase_realtime add table public.messages;
  alter publication supabase_realtime add table public.message_reactions;
exception
  when duplicate_object then null;
end;
$$;
