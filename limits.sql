-- GamersSpot limits, so one player cannot fill the storage or flood others.
-- Run once, after follows.sql. It runs all or nothing. Change the numbers here if you need to.
begin;

-- How fast one player can add rows.
create function public.slow_down() returns trigger
language plpgsql security definer set search_path = '' as $$
declare recent int;
begin
  if auth.uid() is null then return new; end if;
  execute format('select count(*) from public.%I where %I = $1 and created_at > now() - $2::interval', tg_table_name, tg_argv[0])
    into recent using auth.uid(), tg_argv[2];
  if recent >= tg_argv[1]::int then
    raise exception 'You are going too fast. Please wait a while and try again.';
  end if;
  return new;
end $$;
revoke execute on function public.slow_down from public, anon, authenticated;
create index on public.messages (sender, created_at);

create trigger slow_down before insert on public.posts for each row execute function public.slow_down('author', '10', '10 minutes');
create trigger slow_down before insert on public.messages for each row execute function public.slow_down('sender', '30', '1 minute');
create trigger slow_down before insert on public.clip_comments for each row execute function public.slow_down('author', '15', '5 minutes');
create trigger slow_down before insert on public.stories for each row execute function public.slow_down('author', '20', '1 day');
create trigger slow_down before insert on public.play_requests for each row execute function public.slow_down('sender', '20', '1 hour');
create trigger slow_down before insert on public.reports for each row execute function public.slow_down('reporter', '10', '1 day');

-- How many files one player can upload: 5 reels and 20 story photos kept at a time, 30 chat photos a day.
create function public.room_to_upload(bucket text) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < case bucket when 'clips' then 5 when 'stories' then 20 else 30 end
  from storage.objects o
  where o.bucket_id = bucket and split_part(o.name, '/', 1) = auth.uid()::text
    and (bucket <> 'chat' or o.created_at > now() - interval '1 day')
$$;
revoke execute on function public.room_to_upload from public, anon;
grant execute on function public.room_to_upload to authenticated;
create policy "upload limit" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id not in ('clips','stories','chat') or public.room_to_upload(bucket_id));
commit;
