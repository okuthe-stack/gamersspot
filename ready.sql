-- GamersSpot: "Ready to play". Run once, after replies.sql. It runs all or nothing.
begin;
alter table public.profiles add column ready_game text, add column ready_until timestamptz;

-- Lasts one hour. Passing no game switches it off.
create function public.set_ready(p_game text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_banned() then raise exception 'Your account is suspended'; end if;
  if p_game is not null and p_game not in ('eFootball','PUBG Mobile','EA SPORTS FC Mobile','Mobile Legends','Free Fire','Call of Duty: Mobile') then
    raise exception 'Unknown game';
  end if;
  update public.profiles set ready_game = p_game,
    ready_until = case when p_game is null then null else now() + interval '1 hour' end
  where id = auth.uid();
end $$;

-- Who is ready now, leaving out suspended players and anyone blocked either way.
create function public.ready_players() returns table (id uuid, username text, avatar_path text, game text, until timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.avatar_path, p.ready_game, p.ready_until from public.profiles p
  where auth.uid() is not null and p.ready_until > now() and not public.blocked_with(p.id)
    and not exists (select 1 from public.banned b where b.user_id = p.id)
  order by (p.id = auth.uid()) desc, p.ready_until desc limit 30;
$$;
revoke execute on function public.set_ready, public.ready_players from public, anon;
grant execute on function public.set_ready, public.ready_players to authenticated;
commit;
