-- GamersSpot following. Run once, after presence.sql. It runs all or nothing.
begin;
create table public.follows (
  follower uuid not null default auth.uid() references public.profiles on delete cascade,
  followed uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followed),
  check (follower <> followed)
);
create index on public.follows (followed);
alter table public.follows enable row level security;
revoke all on public.follows from anon, authenticated;
grant select, delete on public.follows to authenticated;
grant insert (followed) on public.follows to authenticated;
-- Each player sees only whom they follow and who follows them. Others see just the totals.
create policy read on public.follows for select to authenticated using (auth.uid() in (follower, followed));
create policy add on public.follows for insert to authenticated
  with check (follower = auth.uid() and not public.blocked_with(followed));
create policy remove on public.follows for delete to authenticated using (follower = auth.uid());
create trigger stop_banned before insert or update on public.follows for each row execute function public.stop_banned();

create function public.follow_info(player uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'followers', (select count(*) from public.follows where followed = player),
    'following', (select count(*) from public.follows where follower = player),
    'mine', exists (select 1 from public.follows where follower = auth.uid() and followed = player))
$$;
revoke execute on function public.follow_info from public, anon;
grant execute on function public.follow_info to authenticated;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('message','squad','like','comment','request','accepted','tournament','report','follow','newpost','newreel'));

-- At most one alert of each kind from the same player every 10 minutes.
create function public.notify_quietly(to_user uuid, kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.notifications where user_id = to_user and actor = auth.uid()
      and type = kind and created_at > now() - interval '10 minutes') then
    perform public.notify(to_user, kind, auth.uid()::text);
  end if;
end $$;
create function public.on_follow_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'follows' then
    perform public.notify_quietly(new.followed, 'follow');
  else
    perform public.notify_quietly(follower, case when tg_table_name = 'posts' then 'newpost' else 'newreel' end)
      from public.follows where followed = new.author;
  end if;
  return new;
end $$;
create trigger follow_alert after insert on public.follows for each row execute function public.on_follow_activity();
create trigger follow_alert after insert on public.posts for each row execute function public.on_follow_activity();
create trigger follow_alert after insert on public.clips for each row execute function public.on_follow_activity();

-- Blocking someone ends the following in both directions.
create function public.on_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows where (follower = new.blocker and followed = new.blocked)
    or (follower = new.blocked and followed = new.blocker);
  return new;
end $$;
create trigger unfollow after insert on public.blocks for each row execute function public.on_block();
revoke execute on function public.notify_quietly, public.on_follow_activity, public.on_block from public, anon, authenticated;
commit;
