-- GamersSpot notifications and play requests. Run once, AFTER reels.sql. It runs all or nothing.
begin;
create table public.play_requests (
  id bigint generated always as identity primary key,
  sender uuid not null default auth.uid() references public.profiles on delete cascade,
  receiver uuid not null references public.profiles on delete cascade,
  game text not null check (game in ('eFootball','PUBG Mobile')),
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  check (sender <> receiver)
);
create unique index one_pending on public.play_requests (sender, receiver, game) where status = 'pending';

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  actor uuid not null references public.profiles on delete cascade,
  type text not null check (type in ('message','squad','like','comment','request','accepted')),
  ref text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);

alter table public.play_requests enable row level security;
alter table public.notifications enable row level security;
revoke all on public.play_requests, public.notifications from anon, authenticated;
grant select on public.play_requests, public.notifications to authenticated;
grant insert (receiver, game) on public.play_requests to authenticated;
grant update (status) on public.play_requests to authenticated;
grant update (read) on public.notifications to authenticated;

create policy read on public.play_requests for select to authenticated
  using (auth.uid() in (sender, receiver));
create policy add on public.play_requests for insert to authenticated
  with check (sender = auth.uid() and not public.blocked_with(receiver));
create policy answer on public.play_requests for update to authenticated
  using (receiver = auth.uid() and status = 'pending' and not public.blocked_with(sender))
  with check (receiver = auth.uid() and status in ('accepted','declined'));
create policy read on public.notifications for select to authenticated
  using (user_id = auth.uid() and not public.blocked_with(actor));
create policy mark on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Only the database creates notifications, so nobody can fake one.
create function public.notify(to_user uuid, kind text, about text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if to_user is null or auth.uid() is null or to_user = auth.uid() or public.blocked_with(to_user) then return; end if;
  -- Keep one unread entry per chat, clip or request from the same player.
  delete from public.notifications
    where user_id = to_user and actor = auth.uid() and type = kind and ref = about and not read;
  insert into public.notifications (user_id, actor, type, ref) values (to_user, auth.uid(), kind, about);
end $$;
revoke execute on function public.notify from public, anon, authenticated;

create function public.on_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'messages' then
    perform public.notify(user_id, 'message', new.chat_id::text) from public.chat_members where chat_id = new.chat_id;
  elsif tg_table_name = 'chat_members' then
    if exists (select 1 from public.chats where id = new.chat_id and is_group) then
      perform public.notify(new.user_id, 'squad', new.chat_id::text);
    end if;
  elsif tg_table_name = 'clip_likes' then
    perform public.notify(author, 'like', id::text) from public.clips where id = new.clip_id;
  elsif tg_table_name = 'clip_comments' then
    perform public.notify(author, 'comment', id::text) from public.clips where id = new.clip_id;
  elsif tg_op = 'INSERT' then
    perform public.notify(new.receiver, 'request', new.id::text);
  elsif new.status = 'accepted' then
    perform public.notify(new.sender, 'accepted', new.id::text);
  end if;
  return new;
end $$;
revoke execute on function public.on_activity from public, anon, authenticated;

create trigger notify after insert on public.messages for each row execute function public.on_activity();
create trigger notify after insert on public.chat_members for each row execute function public.on_activity();
create trigger notify after insert on public.clip_likes for each row execute function public.on_activity();
create trigger notify after insert on public.clip_comments for each row execute function public.on_activity();
create trigger notify after insert or update of status on public.play_requests for each row execute function public.on_activity();

alter publication supabase_realtime add table public.notifications;
commit;
