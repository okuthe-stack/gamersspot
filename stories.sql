-- GamersSpot stories. Run once, after schema.sql. It runs all or nothing.
begin;
create table public.stories (
  id bigint generated always as identity primary key,
  author uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null default '' check (char_length(body) <= 200),
  path text unique check (path like author::text || '/%'),
  created_at timestamptz not null default now(),
  check (btrim(body) <> '' or path is not null)
);
alter table public.stories enable row level security;
revoke all on public.stories from anon, authenticated;
grant select, delete on public.stories to authenticated;
grant insert (body, path) on public.stories to authenticated;

-- Others see a story for 24 hours. Authors can still see their own so the app can clean them up.
create policy read on public.stories for select to authenticated
  using (author = auth.uid() or (created_at > now() - interval '24 hours' and not public.blocked_with(author)));
create policy add on public.stories for insert to authenticated with check (author = auth.uid());
create policy remove on public.stories for delete to authenticated using (author = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stories', 'stories', true, 2097152, array['image/jpeg']);
create policy "stories add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "stories see own" on storage.objects for select to authenticated
  using (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "stories remove own" on storage.objects for delete to authenticated
  using (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);

alter publication supabase_realtime add table public.stories;
commit;
