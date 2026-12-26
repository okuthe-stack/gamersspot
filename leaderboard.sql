-- GamersSpot leaderboard and badges. Run once, after reel-size.sql. It runs all or nothing.
-- Nothing new is stored: both are worked out from tournament results.
-- Only finished tournaments with 4 or more players count, so wins are harder to fake.
begin;
create function public.counted_cups(game_name text)
returns table (id bigint, host uuid, champion uuid)
language sql stable security definer set search_path = '' as $$
  select t.id, t.host, t.champion from public.tournaments t
  where t.status = 'done' and (game_name is null or t.game = game_name)
    and (select count(*) from public.tournament_entries e where e.tournament_id = t.id) >= 4
$$;

create function public.leaderboard(game_name text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  with cups as (select * from public.counted_cups(game_name)),
  scores as (
    select champion as player, 1 as title, 0 as win from cups where champion is not null
    union all
    -- A match with no opponent is not a win.
    select m.winner, 0, 1 from public.tournament_matches m join cups c on c.id = m.tournament_id
    where m.winner is not null and m.p1 is not null and m.p2 is not null
  )
  select coalesce(jsonb_agg(x order by x.titles desc, x.wins desc, x.username), '[]') from (
    select p.id, p.username, sum(s.title) as titles, sum(s.win) as wins
    from scores s join public.profiles p on p.id = s.player
    where not public.blocked_with(p.id) and not exists (select 1 from public.banned b where b.user_id = p.id)
    group by p.id, p.username
    order by sum(s.title) desc, sum(s.win) desc, p.username limit 50) x
$$;

-- The numbers behind a player's badges.
create function public.player_stats(player uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with cups as (select * from public.counted_cups(null))
  select jsonb_build_object(
    'titles', (select count(*) from cups where champion = player),
    'wins', (select count(*) from public.tournament_matches m join cups c on c.id = m.tournament_id
      where m.winner = player and m.p1 is not null and m.p2 is not null),
    'hosted', (select count(*) from cups where host = player),
    'reels', (select count(*) from public.clips where author = player),
    'followers', (select count(*) from public.follows where followed = player))
$$;

revoke execute on function public.counted_cups, public.leaderboard, public.player_stats from public, anon, authenticated;
grant execute on function public.leaderboard, public.player_stats to authenticated;
commit;
