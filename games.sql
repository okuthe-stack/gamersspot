-- GamersSpot: four more games. Run once, after edit.sql. It runs all or nothing.
begin;
-- A player ID for each new game.
alter table public.profiles
  add column fc_id text not null default '' check (char_length(fc_id) <= 40),
  add column mlbb_id text not null default '' check (char_length(mlbb_id) <= 40),
  add column freefire_id text not null default '' check (char_length(freefire_id) <= 40),
  add column codm_id text not null default '' check (char_length(codm_id) <= 40);
grant insert (fc_id, mlbb_id, freefire_id, codm_id) on public.profiles to authenticated;
grant update (fc_id, mlbb_id, freefire_id, codm_id) on public.profiles to authenticated;

-- Posts, reels, invites and tournaments accept the new names.
do $$ declare t text; begin
  foreach t in array array['posts','clips','play_requests','tournaments'] loop
    execute format('alter table public.%I drop constraint %I', t, t || '_game_check');
    execute format('alter table public.%I add constraint %I check (game in (%L,%L,%L,%L,%L,%L))', t, t || '_game_check',
      'eFootball', 'PUBG Mobile', 'EA SPORTS FC Mobile', 'Mobile Legends', 'Free Fire', 'Call of Duty: Mobile');
  end loop;
end $$;

-- Same checks as before; the player ID looked for now matches the tournament's game.
create or replace function public.join_tournament(t bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare cup public.tournaments;
begin
  select * into cup from public.tournaments where id = t for update;  -- stops two people taking the last place
  if auth.uid() is null or cup.id is null or public.blocked_with(cup.host) then raise exception 'Tournament not found'; end if;
  if cup.status <> 'open' then raise exception 'Registration is closed'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid()
      and (case cup.game when 'eFootball' then efootball_id when 'PUBG Mobile' then pubg_id
        when 'EA SPORTS FC Mobile' then fc_id when 'Mobile Legends' then mlbb_id
        when 'Free Fire' then freefire_id when 'Call of Duty: Mobile' then codm_id end) <> '') then
    raise exception 'Add your % ID under Me first', cup.game;
  end if;
  if (select count(*) from public.tournament_entries where tournament_id = t) >= cup.max_players then
    raise exception 'This tournament is full';
  end if;
  insert into public.tournament_entries values (t, auth.uid()) on conflict do nothing;
end $$;
commit;
