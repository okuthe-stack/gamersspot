-- GamersSpot in-app account deletion. Run once, after push.sql. It runs all or nothing.
begin;
-- Marks a bracket match where one side left before the match could be played.
alter table public.tournament_matches add column forfeit boolean not null default false;

-- Moves a match winner on. If nobody is coming from the other side, they keep moving.
create function public.advance(match bigint, player uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.tournament_matches; nxt public.tournament_matches;
begin
  update public.tournament_matches set winner = player where id = match returning * into m;
  update public.tournament_matches set
    p1 = case when m.slot % 2 = 0 then player else p1 end,
    p2 = case when m.slot % 2 = 1 then player else p2 end
    where tournament_id = m.tournament_id and round = m.round + 1 and slot = m.slot / 2
    returning * into nxt;
  if nxt.id is null then
    update public.tournaments set status = 'done', champion = player where id = m.tournament_id;
    perform public.notify(user_id, 'tournament', m.tournament_id::text) from public.tournament_entries where tournament_id = m.tournament_id;
  elsif nxt.forfeit then
    perform public.advance(nxt.id, player);
  elsif nxt.p1 is not null and nxt.p2 is not null then
    perform public.notify(nxt.p1, 'tournament', m.tournament_id::text);
    perform public.notify(nxt.p2, 'tournament', m.tournament_id::text);
  end if;
end $$;

-- Called when one side of an unplayed match has left. "other" is whoever is on the other side, if anyone.
create function public.walkover(match bigint, other uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.tournament_matches; nxt public.tournament_matches;
begin
  select * into m from public.tournament_matches where id = match;
  if other is not null then
    perform public.advance(match, other);
  elsif not m.forfeit then
    update public.tournament_matches set forfeit = true where id = match;
  else
    -- Both sides left, so nobody goes on from this match.
    select * into nxt from public.tournament_matches
      where tournament_id = m.tournament_id and round = m.round + 1 and slot = m.slot / 2;
    if nxt.id is null then
      update public.tournaments set status = 'done' where id = m.tournament_id;
    else
      perform public.walkover(nxt.id, case when m.slot % 2 = 0 then nxt.p2 else nxt.p1 end);
    end if;
  end if;
end $$;
revoke execute on function public.advance, public.walkover from public, anon, authenticated;

-- Same checks as before; moving the winner on is now done by advance().
create or replace function public.set_winner(match bigint, player uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.tournament_matches; cup public.tournaments;
begin
  select * into m from public.tournament_matches where id = match;
  select * into cup from public.tournaments where id = m.tournament_id for update;
  select * into m from public.tournament_matches where id = match;
  if cup.id is null or cup.host is distinct from auth.uid() then raise exception 'Only the host can record results'; end if;
  if m.winner is not null then raise exception 'This result is already recorded'; end if;
  if m.p1 is null or m.p2 is null or player is null or player not in (m.p1, m.p2) then raise exception 'That match is not ready'; end if;
  perform public.advance(match, player);
end $$;

-- A player can delete only their own account. Everything linked to the profile goes with it.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); m public.tournament_matches;
begin
  if me is null then raise exception 'Sign in first'; end if;
  -- The app removes videos and photos first. Stop if any are left behind.
  if exists (select 1 from storage.objects where bucket_id in ('clips','stories') and split_part(name, '/', 1) = me::text) then
    raise exception 'Some of your files could not be removed. Please try again.';
  end if;
  -- In running tournaments, the opponent goes through.
  perform 1 from public.tournaments t where t.status = 'live' and t.host <> me
    and exists (select 1 from public.tournament_entries e where e.tournament_id = t.id and e.user_id = me) for update;
  for m in select x.* from public.tournament_matches x join public.tournaments t on t.id = x.tournament_id
      where t.status = 'live' and t.host <> me and x.winner is null and (x.p1 = me or x.p2 = me) loop
    update public.tournament_matches set p1 = nullif(p1, me), p2 = nullif(p2, me) where id = m.id;
    perform public.walkover(m.id, case when m.p1 = me then m.p2 else m.p1 end);
  end loop;
  delete from public.chats c where not c.is_group
    and exists (select 1 from public.chat_members where chat_id = c.id and user_id = me);
  delete from auth.users where id = me;
  delete from public.chats c where not exists (select 1 from public.chat_members where chat_id = c.id);
end $$;
revoke execute on function public.delete_my_account from public, anon;
grant execute on function public.delete_my_account to authenticated;
commit;
