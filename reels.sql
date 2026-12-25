-- GamersSpot Reels. Run once in the SQL Editor, after schema.sql. It runs all or nothing.
begin;
create table public.clips (
  id bigint generated always as identity primary key,
  author uuid not null default auth.uid() references public.profiles on delete cascade,
  game text not null check (game in ('eFootball','PUBG Mobile')),
  caption text not null default '' check (char_length(caption) <= 150),
  path text not null unique,
  created_at timestamptz not null default now(),
  check (path like author::text || '/%')
);
create table public.clip_likes (
  clip_id bigint references public.clips on delete cascade,
  user_id uuid default auth.uid() references public.profiles on delete cascade,
  primary key (clip_id, user_id)
);
create table public.clip_comments (
  id bigint generated always as identity primary key,
  clip_id bigint not null references public.clips on delete cascade,
  author uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now()
);
create index on public.clip_comments (clip_id);

alter table public.clips enable row level security;
alter table public.clip_likes enable row level security;
alter table public.clip_comments enable row level security;
revoke all on public.clips, public.clip_likes, public.clip_comments from anon, authenticated;
grant select, delete on public.clips, public.clip_likes, public.clip_comments to authenticated;
grant insert (game, caption, path) on public.clips to authenticated;
grant insert (clip_id) on public.clip_likes to authenticated;
grant insert (clip_id, body) on public.clip_comments to authenticated;

create policy read on public.clips for select to authenticated using (not public.blocked_with(author));
create policy add on public.clips for insert to authenticated with check (author = auth.uid());
create policy remove on public.clips for delete to authenticated using (author = auth.uid());
create policy read on public.clip_likes for select to authenticated
  using (exists (select 1 from public.clips c where c.id = clip_id));
create policy add on public.clip_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.clips c where c.id = clip_id));
create policy remove on public.clip_likes for delete to authenticated using (user_id = auth.uid());
create policy read on public.clip_comments for select to authenticated
  using (not public.blocked_with(author) and exists (select 1 from public.clips c where c.id = clip_id));
create policy add on public.clip_comments for insert to authenticated
  with check (author = auth.uid() and exists (select 1 from public.clips c where c.id = clip_id));
-- You can delete your own comment, or any comment on your own clip.
create policy remove on public.clip_comments for delete to authenticated
  using (author = auth.uid() or exists (select 1 from public.clips c where c.id = clip_id and c.author = auth.uid()));

-- Video storage: 20 MB per file, MP4 or WebM, each player writes only to their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('clips', 'clips', true, 20971520, array['video/mp4','video/webm']);
create policy "clips add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'clips' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "clips see own" on storage.objects for select to authenticated
  using (bucket_id = 'clips' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "clips remove own" on storage.objects for delete to authenticated
  using (bucket_id = 'clips' and (storage.foldername(name))[1] = auth.uid()::text);
commit;
