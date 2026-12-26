-- GamersSpot: players can delete the messages they sent. Run once, after chat-photos.sql.
begin;
grant delete on public.messages to authenticated;
create policy remove on public.messages for delete to authenticated
  using (sender = auth.uid() and public.is_member(chat_id));
commit;
