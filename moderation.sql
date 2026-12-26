-- GamersSpot moderation. Run once, after delete-account.sql. It runs all or nothing.
-- The admin's username is set a few lines below. To use another account, change it before running.
begin;
create table public.admins (user_id uuid primary key references public.profiles on delete cascade);
do $$ begin
  insert into public.admins select id from public.profiles where username = 'clause002';
  if not found then raise exception 'No player has that username. Put your own GamersSpot username in this file.'; end if;
end $$;

create table public.banned (
  user_id uuid primary key references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
-- No access for the app: these two tables are reached only through the functions below.
alter table public.admins enable row level security;
alter table public.banned enable row level security;
revoke all on public.admins, public.banned from anon, authenticated;
alter table public.reports add column handled_at timestamptz;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;
create function public.is_banned() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.banned where user_id = auth.uid())
$$;
create function public.my_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('admin', public.is_admin(), 'banned', public.is_banned())
$$;

-- A suspended player cannot post, chat, comment, like, join or change anything.
create function public.stop_banned() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_banned() then raise exception 'Your account is suspended'; end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['posts','messages','chats','chat_members','clips','clip_likes','clip_comments','stories',
    'play_requests','tournaments','tournament_entries','tournament_matches','reports'] loop
    execute format('create trigger stop_banned before insert or update on public.%I for each row execute function public.stop_banned()', t);
  end loop;
end $$;
create trigger stop_banned before update on public.profiles for each row execute function public.stop_banned();
create policy "no uploads when suspended" on storage.objects as restrictive for insert to authenticated
  with check (not public.is_banned());
-- Admins can remove other players' videos and photos.
create policy "admin sees files" on storage.objects for select to authenticated
  using (bucket_id in ('clips','stories') and public.is_admin());
create policy "admin removes files" on storage.objects for delete to authenticated
  using (bucket_id in ('clips','stories') and public.is_admin());

-- Tell the admins about each new report (this also sends the phone alert).
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('message','squad','like','comment','request','accepted','tournament','report'));
create function public.on_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- One unread alert per reporter, so one person cannot flood you.
  delete from public.notifications where actor = new.reporter and type = 'report' and not read;
  insert into public.notifications (user_id, actor, type, ref)
    select user_id, new.reporter, 'report', new.id::text from public.admins where user_id <> new.reporter;
  return new;
end $$;
create trigger on_report after insert on public.reports for each row execute function public.on_report();

create function public.require_admin() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
end $$;

create function public.mod_overview() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'reports', coalesce((select jsonb_agg(x) from (
      select r.id, r.reason, r.created_at, r.reported, a.username as reporter_name, b.username as reported_name,
        exists (select 1 from public.banned where user_id = r.reported) as banned
      from public.reports r join public.profiles a on a.id = r.reporter join public.profiles b on b.id = r.reported
      where r.handled_at is null order by r.created_at desc limit 50) x), '[]'),
    'banned', coalesce((select jsonb_agg(x) from (
      select p.id, p.username from public.banned n join public.profiles p on p.id = n.user_id order by n.created_at desc) x), '[]'));
end $$;

-- What a player has shared with others. Private chats are not included.
create function public.mod_content(player uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return coalesce((select jsonb_agg(x) from (
    select 'post' as kind, id, body as text, null as path, created_at from public.posts where author = player
    union all select 'reel', id, caption, path, created_at from public.clips where author = player
    union all select 'story', id, body, path, created_at from public.stories where author = player
    union all select 'comment', id, body, null, created_at from public.clip_comments where author = player
    union all select 'tournament', id, name, null, created_at from public.tournaments where host = player
    union all select 'bio', 0, bio, null, created_at from public.profiles where id = player and bio <> ''
    order by created_at desc limit 60) x), '[]');
end $$;

create function public.mod_delete(kind text, item bigint, player uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if kind = 'post' then delete from public.posts where id = item and author = player;
  elsif kind = 'reel' then delete from public.clips where id = item and author = player;
  elsif kind = 'story' then delete from public.stories where id = item and author = player;
  elsif kind = 'comment' then delete from public.clip_comments where id = item and author = player;
  elsif kind = 'tournament' then delete from public.tournaments where id = item and host = player;
  elsif kind = 'bio' then update public.profiles set bio = '' where id = player;
  end if;
end $$;

-- Suspends a player and removes what they shared. The app removes their files.
create function public.mod_ban(player uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if exists (select 1 from public.admins where user_id = player) then raise exception 'You cannot suspend an admin'; end if;
  insert into public.banned (user_id) values (player) on conflict do nothing;
  delete from public.posts where author = player;
  delete from public.clips where author = player;
  delete from public.stories where author = player;
  delete from public.clip_comments where author = player;
  delete from public.tournaments where host = player and status <> 'done';
  delete from public.play_requests where sender = player and status = 'pending';
  update public.profiles set bio = '' where id = player;
  update public.reports set handled_at = now() where reported = player and handled_at is null;
end $$;

create function public.mod_unban(player uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  delete from public.banned where user_id = player;
end $$;

create function public.mod_dismiss(report bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.reports set handled_at = now() where id = report;
end $$;

-- A suspended player cannot delete the account and sign straight up again. They can still ask by email.
alter function public.delete_my_account() rename to delete_account_unchecked;
revoke execute on function public.delete_account_unchecked from public, anon, authenticated;
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_banned() then raise exception 'Your account is suspended. Email us to have it deleted.'; end if;
  perform public.delete_account_unchecked();
end $$;

revoke execute on function public.is_admin, public.is_banned, public.my_status, public.stop_banned, public.on_report,
  public.require_admin, public.mod_overview, public.mod_content, public.mod_delete, public.mod_ban, public.mod_unban,
  public.mod_dismiss, public.delete_my_account from public, anon, authenticated;
grant execute on function public.is_admin, public.is_banned, public.my_status, public.mod_overview, public.mod_content,
  public.mod_delete, public.mod_ban, public.mod_unban, public.mod_dismiss, public.delete_my_account to authenticated;
commit;
