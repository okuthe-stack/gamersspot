-- GamersSpot: players can edit their own posts and reel captions. Run once, after voice.sql.
-- It runs all or nothing. Suspended players are already stopped from editing by moderation.sql.
begin;
alter table public.posts add column edited_at timestamptz;
alter table public.clips add column edited_at timestamptz;
-- Only the text can be changed.
grant update (body) on public.posts to authenticated;
grant update (caption) on public.clips to authenticated;
create policy edit on public.posts for update to authenticated using (author = auth.uid()) with check (author = auth.uid());
create policy edit on public.clips for update to authenticated using (author = auth.uid()) with check (author = auth.uid());

-- The database records the edit itself, so it cannot be hidden.
create function public.mark_edited() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.edited_at = now();
  return new;
end $$;
revoke execute on function public.mark_edited from public, anon, authenticated;
create trigger mark_edited before update of body on public.posts for each row
  when (old.body is distinct from new.body) execute function public.mark_edited();
create trigger mark_edited before update of caption on public.clips for each row
  when (old.caption is distinct from new.caption) execute function public.mark_edited();
commit;
