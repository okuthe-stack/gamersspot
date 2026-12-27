-- GamersSpot profile photos. Run once, after games.sql. It runs all or nothing.
begin;
alter table public.profiles add column avatar_path text
  constraint profiles_avatar_path_check check (avatar_path ~ '^[0-9a-f-]{36}/[0-9]+\.jpg$' and split_part(avatar_path, '/', 1) = id::text);
grant update (avatar_path) on public.profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 524288, array['image/jpeg']);
create policy "avatars add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and split_part(name, '/', 1) = auth.uid()::text);
create policy "avatars see own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (split_part(name, '/', 1) = auth.uid()::text or public.is_admin()));
create policy "avatars remove own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (split_part(name, '/', 1) = auth.uid()::text or public.is_admin()));

-- The upload limits now cover profile photos too (3 files per player).
create or replace function public.room_to_upload(bucket text) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < case bucket when 'clips' then 5 when 'stories' then 20 when 'avatars' then 3 else 60 end
  from storage.objects o
  where o.bucket_id = bucket and split_part(o.name, '/', 1) = auth.uid()::text
    and (bucket <> 'chat' or o.created_at > now() - interval '1 day')
$$;
drop policy "upload limit" on storage.objects;
create policy "upload limit" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id not in ('clips','stories','chat','avatars') or public.room_to_upload(bucket_id));

-- Admins can see and remove a player's photo, and suspending a player clears it.
create or replace function public.mod_content(player uuid) returns jsonb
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
    union all select 'photo', 0, '', avatar_path, created_at from public.profiles where id = player and avatar_path is not null
    order by created_at desc limit 60) x), '[]');
end $$;

create or replace function public.mod_delete(kind text, item bigint, player uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if kind = 'post' then delete from public.posts where id = item and author = player;
  elsif kind = 'reel' then delete from public.clips where id = item and author = player;
  elsif kind = 'story' then delete from public.stories where id = item and author = player;
  elsif kind = 'comment' then delete from public.clip_comments where id = item and author = player;
  elsif kind = 'tournament' then delete from public.tournaments where id = item and host = player;
  elsif kind = 'bio' then update public.profiles set bio = '' where id = player;
  elsif kind = 'photo' then update public.profiles set avatar_path = null where id = player;
  end if;
end $$;

create function public.clear_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set avatar_path = null where id = new.user_id;
  return new;
end $$;
revoke execute on function public.clear_photo from public, anon, authenticated;
create trigger clear_photo after insert on public.banned for each row execute function public.clear_photo();
commit;
