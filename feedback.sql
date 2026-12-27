-- "Send feedback" for GamersSpot. Run once, after photos.sql. It runs all or nothing.
begin;
create table public.feedback (
  id bigint generated always as identity primary key,
  author uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index on public.feedback (author, created_at);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant select, delete on public.feedback to authenticated;
grant insert (body) on public.feedback to authenticated;
-- Any player can send. Only an admin can read or remove.
create policy add on public.feedback for insert to authenticated with check (author = auth.uid());
create policy read on public.feedback for select to authenticated using (public.is_admin());
create policy remove on public.feedback for delete to authenticated using (public.is_admin());
create trigger slow_down before insert on public.feedback for each row execute function public.slow_down('author', '5', '1 day');
create trigger stop_banned before insert on public.feedback for each row execute function public.stop_banned();
commit;
