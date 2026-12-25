-- GamersSpot tournaments. Run once, after notify.sql. It runs all or nothing.
begin;
create table public.tournaments (
  id bigint generated always as identity primary key,
  host uuid not null default auth.uid() references public.profiles on delete cascade,
  name text not null check (char_length(btrim(name)) between 3 and 60),
  game text not null check (game in ('eFootball','PUBG Mobile')),
  starts_at timestamptz not null,
  max_players int not null check (max_players between 2 and 64),
  details text not null default '' check (char_length(details) <= 300),
  status text not null default 'open' check (status in ('open','live','done')),
  champion uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
create table public.tournament_entries (
  tournament_id bigint references public.tournaments on delete cascade,
  user_id uuid default auth.uid() references public.profiles on delete cascade,
  primary key (tournament_id, user_id)
);
create table public.tournament_matches (
  id bigint generated always as identity primary key,
  tournament_id bigint not null references public.tournaments on delete cascade,
  round int not null,
  slot int not null,
  p1 uuid references public.profiles on delete set null,
  p2 uuid references public.profiles on delete set null,
  winner uuid references public.profiles on delete set null,
  unique (tournament_id, round, slot)
);

alter table public.tournaments enable row level security;
alter table public.tournament_entries enable row level security;
alter table public.tournament_matches enable row level security;
revoke all on public.tournaments, public.tournament_entries, public.tournament_matches from anon, authenticated;
grant select on public.tournaments, public.tournament_entries, public.tournament_matches to authenticated;
grant insert (name, game, starts_at, max_players, details) on public.tournaments to authenticated;
grant delete on public.tournaments, public.tournament_entries to authenticated;

create policy read on public.tournaments for select to authenticated using (not public.blocked_with(host));
create policy add on public.tournaments for insert to authenticated with check (host = auth.uid());
create policy remove on public.tournaments for delete to authenticated using (host = auth.uid());
create policy read on public.tournament_entries for select to authenticated using (true);
-- Leave while registration is open. Joining goes through join_tournament().
create policy leave on public.tournament_entries for delete to authenticated
  using (user_id = auth.uid() and exists (select 1 from public.tournaments t where t.id = tournament_id and t.status = 'open'));
create policy read on public.tournament_matches for select to authenticated using (true);

create function public.join_tournament(t bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare cup public.tournaments;
begin
  select * into cup from public.tournaments where id = t for update;  -- stops two people taking the last place
  if auth.uid() is null or cup.id is null or public.blocked_with(cup.host) then raise exception 'Tournament not found'; end if;
  if cup.status <> 'open' then raise exception 'Registration is closed'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid()
      and (case when cup.game = 'eFootball' then efootball_id else pubg_id end) <> '') then
    raise exception 'Add your % ID under Me first', cup.game;
  end if;
  if (select count(*) from public.tournament_entries where tournament_id = t) >= cup.max_players then
    raise exception 'This tournament is full';
  end if;
  insert into public.tournament_entries values (t, auth.uid()) on conflict do nothing;
end $$;

create function public.start_tournament(t bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare cup public.tournaments; players uuid[]; n int; size int := 2; rounds int := 1; byes int; k int := 1;
begin
  select * into cup from public.tournaments where id = t for update;
  if cup.id is null or cup.host is distinct from auth.uid() then raise exception 'Only the host can start it'; end if;
  if cup.status <> 'open' then raise exception 'It has already started'; end if;
  select array_agg(user_id order by random()) into players from public.tournament_entries where tournament_id = t;
  n := coalesce(array_length(players, 1), 0);
  if n < 2 then raise exception 'You need at least 2 players'; end if;
  while size < n loop size := size * 2; rounds := rounds + 1; end loop;
  byes := size - n;
  for r in 1..rounds loop
    for s in 0..(size / (2 ^ r)::int) - 1 loop
      insert into public.tournament_matches (tournament_id, round, slot) values (t, r, s);
    end loop;
  end loop;
  for s in 0..(size / 2) - 1 loop
    if s < byes then
      -- This player has no opponent and moves straight to round 2.
      update public.tournament_matches set p1 = players[k], winner = players[k] where tournament_id = t and round = 1 and slot = s;
      update public.tournament_matches set
        p1 = case when s % 2 = 0 then players[k] else p1 end,
        p2 = case when s % 2 = 1 then players[k] else p2 end
        where tournament_id = t and round = 2 and slot = s / 2;
      k := k + 1;
    else
      update public.tournament_matches set p1 = players[k], p2 = players[k + 1] where tournament_id = t and round = 1 and slot = s;
      k := k + 2;
    end if;
  end loop;
  update public.tournaments set status = 'live' where id = t;
  perform public.notify(user_id, 'tournament', t::text) from public.tournament_entries where tournament_id = t;
end $$;

create function public.set_winner(match bigint, player uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare m public.tournament_matches; cup public.tournaments; nxt public.tournament_matches;
begin
  select * into m from public.tournament_matches where id = match;
  select * into cup from public.tournaments where id = m.tournament_id for update;
  select * into m from public.tournament_matches where id = match;
  if cup.id is null or cup.host is distinct from auth.uid() then raise exception 'Only the host can record results'; end if;
  if m.winner is not null then raise exception 'This result is already recorded'; end if;
  if m.p1 is null or m.p2 is null or player is null or player not in (m.p1, m.p2) then raise exception 'That match is not ready'; end if;
  update public.tournament_matches set winner = player where id = match;
  update public.tournament_matches set
    p1 = case when m.slot % 2 = 0 then player else p1 end,
    p2 = case when m.slot % 2 = 1 then player else p2 end
    where tournament_id = m.tournament_id and round = m.round + 1 and slot = m.slot / 2
    returning * into nxt;
  if nxt.id is null then
    update public.tournaments set status = 'done', champion = player where id = cup.id;
    perform public.notify(user_id, 'tournament', cup.id::text) from public.tournament_entries where tournament_id = cup.id;
  elsif nxt.p1 is not null and nxt.p2 is not null then
    perform public.notify(nxt.p1, 'tournament', cup.id::text);
    perform public.notify(nxt.p2, 'tournament', cup.id::text);
  end if;
end $$;

revoke execute on function public.join_tournament, public.start_tournament, public.set_winner from public, anon;
grant execute on function public.join_tournament, public.start_tournament, public.set_winner to authenticated;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('message','squad','like','comment','request','accepted','tournament'));

alter publication supabase_realtime add table public.tournament_entries, public.tournament_matches;
commit;
