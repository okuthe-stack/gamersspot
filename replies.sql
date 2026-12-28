-- GamersSpot: reply to a message, react to it, and see when it is delivered and read.
-- Run once, after calls.sql. It runs all or nothing.
begin;

-- Replies. A reply can only quote a message from the same chat.
alter table public.messages add column reply_to bigint references public.messages on delete set null;
create index on public.messages (reply_to) where reply_to is not null;
grant insert (reply_to) on public.messages to authenticated;

create function public.check_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.reply_to is not null and not exists (select 1 from public.messages where id = new.reply_to and chat_id = new.chat_id) then
    new.reply_to := null;
  end if;
  return new;
end $$;
revoke execute on function public.check_reply from public, anon, authenticated;
create trigger check_reply before insert on public.messages for each row execute function public.check_reply();

-- Reactions: one for each player on each message.
create table public.message_reactions (
  message_id bigint not null references public.messages on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  emoji text not null check (emoji in ('👍','❤️','😂','😮','😢','🔥')),
  primary key (message_id, user_id)
);
alter table public.message_reactions enable row level security;
revoke all on public.message_reactions from anon, authenticated;
grant select on public.message_reactions to authenticated;  -- changes go through react()
-- Seen only by those who can see the message itself.
create policy read on public.message_reactions for select to authenticated
  using (exists (select 1 from public.messages m where m.id = message_id) and not public.blocked_with(user_id));

-- Tapping the same reaction again takes it off.
create function public.react(p_message bigint, p_emoji text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_banned() then raise exception 'Your account is suspended'; end if;
  if not exists (select 1 from public.messages where id = p_message and public.can_send(chat_id)) then return; end if;
  delete from public.message_reactions where message_id = p_message and user_id = auth.uid() and emoji = p_emoji;
  if found then return; end if;
  insert into public.message_reactions (message_id, user_id, emoji) values (p_message, auth.uid(), p_emoji)
    on conflict (message_id, user_id) do update set emoji = excluded.emoji;
end $$;

-- Ticks: how far each member of a chat has received and read.
alter table public.chat_members add column delivered_at timestamptz, add column read_at timestamptz;

-- The player's app is open, so everything sent to them so far has arrived.
create function public.mark_delivered() returns void
language sql security definer set search_path = '' as $$
  update public.chat_members m set delivered_at = now()
  where m.user_id = auth.uid() and public.can_send(m.chat_id)
    and exists (select 1 from public.messages x where x.chat_id = m.chat_id and x.sender <> auth.uid()
                and x.created_at > coalesce(m.delivered_at, '-infinity'));
$$;

-- The player has a chat on screen. With read receipts off, it only counts as delivered.
create function public.mark_chat_read(p_chat uuid, p_receipt boolean) returns void
language sql security definer set search_path = '' as $$
  update public.chat_members m set delivered_at = now(), read_at = case when p_receipt then now() else m.read_at end
  where m.chat_id = p_chat and m.user_id = auth.uid() and public.can_send(p_chat)
    and exists (select 1 from public.messages x where x.chat_id = p_chat and x.sender <> auth.uid()
                and x.created_at > coalesce(case when p_receipt then m.read_at else m.delivered_at end, '-infinity'));
$$;

revoke execute on function public.react, public.mark_delivered, public.mark_chat_read from public, anon;
grant execute on function public.react, public.mark_delivered, public.mark_chat_read to authenticated;

alter publication supabase_realtime add table public.message_reactions;
commit;
