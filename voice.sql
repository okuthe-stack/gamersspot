-- GamersSpot voice notes. Run once, after leaderboard.sql. It runs all or nothing.
begin;
-- Stored like chat photos, as sender/chat/time.ext, so the same private-chat rules apply.
alter table public.messages add column voice_path text
  constraint messages_voice_path_check check (
    voice_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]+\.(m4a|webm|ogg)$'
    and split_part(voice_path, '/', 1) = sender::text and split_part(voice_path, '/', 2) = chat_id::text);
grant insert (voice_path) on public.messages to authenticated;
update storage.buckets set allowed_mime_types = array['image/jpeg','audio/mp4','audio/webm','audio/ogg'] where id = 'chat';

-- Chat photos and voice notes share one daily limit, raised from 30 to 60.
create or replace function public.room_to_upload(bucket text) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < case bucket when 'clips' then 5 when 'stories' then 20 else 60 end
  from storage.objects o
  where o.bucket_id = bucket and split_part(o.name, '/', 1) = auth.uid()::text
    and (bucket <> 'chat' or o.created_at > now() - interval '1 day')
$$;
commit;
