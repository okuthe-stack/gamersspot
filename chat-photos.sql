-- GamersSpot photos in chat. Run once, after moderation.sql. It runs all or nothing.
begin;
-- Each photo is stored as sender/chat/time.jpg, so a message can only point to its own sender's photo in that chat.
alter table public.messages add column photo_path text
  constraint messages_photo_path_check check (
    photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]+\.jpg$'
    and split_part(photo_path, '/', 1) = sender::text and split_part(photo_path, '/', 2) = chat_id::text);
grant insert (photo_path) on public.messages to authenticated;

-- A private bucket: photos have no public link.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 2097152, array['image/jpeg']);
create policy "chat photos add" on storage.objects for insert to authenticated with check (
  case when bucket_id = 'chat' then (storage.foldername(name))[1] = auth.uid()::text
    and public.can_send(((storage.foldername(name))[2])::uuid) else false end);
create policy "chat photos see" on storage.objects for select to authenticated using (
  case when bucket_id = 'chat' then (storage.foldername(name))[1] = auth.uid()::text
    or (public.is_member(((storage.foldername(name))[2])::uuid)
      and not public.blocked_with(((storage.foldername(name))[1])::uuid)) else false end);
create policy "chat photos remove own" on storage.objects for delete to authenticated using (
  bucket_id = 'chat' and (storage.foldername(name))[1] = auth.uid()::text);

-- Deleting an account now also requires its chat photos to be gone.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_banned() then raise exception 'Your account is suspended. Email us to have it deleted.'; end if;
  if exists (select 1 from storage.objects where bucket_id = 'chat' and split_part(name, '/', 1) = auth.uid()::text) then
    raise exception 'Some of your photos could not be removed. Please try again.';
  end if;
  perform public.delete_account_unchecked();
end $$;
commit;
