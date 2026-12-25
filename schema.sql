-- GamersSpot database. Run once in the Supabase SQL Editor on a new project.
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  bio text not null default '' check (char_length(bio) <= 160),
  efootball_id text not null default '' check (char_length(efootball_id) <= 40),
  pubg_id text not null default '' check (char_length(pubg_id) <= 40),
  created_at timestamptz not null default now()
);
create table public.posts (
  id bigint generated always as identity primary key,
  author uuid not null default auth.uid() references public.profiles on delete cascade,
  game text not null check (game in ('eFootball','PUBG Mobile')),
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create table public.chats (
  id uuid primary key default gen_random_uuid(),
  name text check (char_length(name) <= 40),
  is_group boolean not null,
  dm_key text unique,
  created_at timestamptz not null default now()
);
create table public.chat_members (
  chat_id uuid references public.chats on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  primary key (chat_id, user_id)
);
create table public.messages (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.chats on delete cascade,
  sender uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.messages (chat_id, created_at desc);
create index on public.chat_members (user_id);
create table public.blocks (
  blocker uuid not null default auth.uid() references public.profiles on delete cascade,
  blocked uuid not null references public.profiles on delete cascade,
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create table public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null default auth.uid() references public.profiles on delete cascade,
  reported uuid not null references public.profiles on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  created_at timestamptz not null default now()
);

-- Helpers. They only ever answer questions about the signed-in user.
create function public.is_member(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_members where chat_id = c and user_id = auth.uid())
$$;
create function public.blocked_with(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks
    where (blocker = auth.uid() and blocked = other) or (blocker = other and blocked = auth.uid()))
$$;
create function public.can_send(c uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_member(c) and not exists (
    select 1 from public.chats ch join public.chat_members m on m.chat_id = ch.id
    where ch.id = c and not ch.is_group and m.user_id <> auth.uid() and public.blocked_with(m.user_id))
$$;

-- Chats are created only through these two functions.
create function public.create_dm(other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k text; c uuid;
begin
  if auth.uid() is null or other = auth.uid() then raise exception 'Not allowed'; end if;
  if public.blocked_with(other) then raise exception 'You cannot chat with this player'; end if;
  k := least(auth.uid(), other)::text || ':' || greatest(auth.uid(), other)::text;
  insert into public.chats (is_group, dm_key) values (false, k) on conflict (dm_key) do nothing;
  select id into c from public.chats where dm_key = k;
  insert into public.chat_members values (c, auth.uid()), (c, other) on conflict do nothing;
  return c;
end $$;
create function public.create_squad(squad_name text, usernames text[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c uuid; ids uuid[];
begin
  if auth.uid() is null then raise exception 'Not allowed'; end if;
  if coalesce(btrim(squad_name), '') = '' then raise exception 'Give the squad a name'; end if;
  select array_agg(id) into ids from public.profiles
    where username = any(usernames) and id <> auth.uid() and not public.blocked_with(id);
  if ids is null then raise exception 'No players found with those usernames'; end if;
  if array_length(ids, 1) > 19 then raise exception 'A squad can have 20 players at most'; end if;
  insert into public.chats (name, is_group) values (btrim(squad_name), true) returning id into c;
  insert into public.chat_members select c, unnest(array_append(ids, auth.uid()));
  return c;
end $$;

-- Access rules
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.chats enable row level security;
alter table public.chat_members enable row level security;
alter table public.messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;

revoke all on public.profiles, public.posts, public.chats, public.chat_members,
  public.messages, public.blocks, public.reports from anon, authenticated;
grant select on public.profiles, public.posts, public.chats, public.chat_members,
  public.messages, public.blocks to authenticated;
grant insert (id, username, bio, efootball_id, pubg_id) on public.profiles to authenticated;
grant update (username, bio, efootball_id, pubg_id) on public.profiles to authenticated;
grant insert (game, body) on public.posts to authenticated;
grant delete on public.posts, public.chat_members, public.blocks to authenticated;
grant insert (chat_id, body) on public.messages to authenticated;
grant insert (blocked) on public.blocks to authenticated;
grant insert (reported, reason) on public.reports to authenticated;

create policy read on public.profiles for select to authenticated using (true);
create policy add on public.profiles for insert to authenticated with check (id = auth.uid());
create policy edit on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy read on public.posts for select to authenticated using (not public.blocked_with(author));
create policy add on public.posts for insert to authenticated with check (author = auth.uid());
create policy remove on public.posts for delete to authenticated using (author = auth.uid());
create policy read on public.chats for select to authenticated using (public.is_member(id));
create policy read on public.chat_members for select to authenticated using (public.is_member(chat_id));
create policy leave on public.chat_members for delete to authenticated
  using (user_id = auth.uid() and exists (select 1 from public.chats c where c.id = chat_id and c.is_group));
create policy read on public.messages for select to authenticated
  using (public.is_member(chat_id) and not public.blocked_with(sender));
create policy add on public.messages for insert to authenticated
  with check (sender = auth.uid() and public.can_send(chat_id));
create policy own on public.blocks for all to authenticated using (blocker = auth.uid()) with check (blocker = auth.uid());
create policy add on public.reports for insert to authenticated with check (reporter = auth.uid());

revoke execute on function public.is_member, public.blocked_with, public.can_send,
  public.create_dm, public.create_squad from public, anon;
grant execute on function public.is_member, public.blocked_with, public.can_send,
  public.create_dm, public.create_squad to authenticated;

-- Live updates
alter publication supabase_realtime add table public.messages, public.chat_members;
