-- Lets a chat message carry the story photo it replies to. Run once, after stories.sql.
begin;
alter table public.messages add column story_path text
  check (story_path ~ '^[0-9a-f-]{36}/[0-9]+\.jpg$');
grant insert (story_path) on public.messages to authenticated;
commit;
