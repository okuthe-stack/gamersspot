-- GamersSpot online and typing status. Run once, after delete-messages.sql.
-- These rules apply to "private" live channels. Nothing is saved in any table.
begin;
-- Signed-in players can see who is online, and show that they are.
create policy "online see" on realtime.messages for select to authenticated using (
  extension = 'presence' and realtime.topic() = 'online');
create policy "online show" on realtime.messages for insert to authenticated with check (
  extension = 'presence' and realtime.topic() = 'online' and not public.is_banned());
-- "Typing" signals stay inside a chat: only its members can receive or send them.
create policy "typing see" on realtime.messages for select to authenticated using (
  case when extension = 'broadcast' and realtime.topic() ~ '^chat:[0-9a-f-]{36}$'
    then public.is_member(substr(realtime.topic(), 6)::uuid) else false end);
create policy "typing send" on realtime.messages for insert to authenticated with check (
  case when extension = 'broadcast' and realtime.topic() ~ '^chat:[0-9a-f-]{36}$'
    then public.can_send(substr(realtime.topic(), 6)::uuid) and not public.is_banned() else false end);
commit;
