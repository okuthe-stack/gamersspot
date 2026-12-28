-- GamersSpot: voice and video calls, delete chat, delete a message for yourself.
-- Run once, after feedback.sql. It runs all or nothing.
begin;

-- One row per call. The two phones swap their connection details through it.
create table public.calls (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.chats on delete cascade,
  caller uuid not null references public.profiles on delete cascade,
  callee uuid not null references public.profiles on delete cascade,
  video boolean not null,
  status text not null default 'ringing' check (status in ('ringing','active','ended','declined','missed')),
  offer text check (length(offer) < 30000),
  answer text check (length(answer) < 30000),
  created_at timestamptz not null default now()
);
create index on public.calls (callee, created_at desc);
create index on public.calls (caller, created_at desc);
alter table public.calls enable row level security;
revoke all on public.calls from anon, authenticated;
grant select on public.calls to authenticated;  -- changes go through the functions below
create policy read on public.calls for select to authenticated
  using ((caller = auth.uid() and not public.blocked_with(callee)) or (callee = auth.uid() and not public.blocked_with(caller)));

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('message','squad','like','comment','request','accepted','tournament','report','follow','newpost','newreel','call'));

create function public.start_call(p_chat uuid, p_video boolean, p_offer text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare other uuid; new_id bigint;
begin
  if auth.uid() is null or public.is_banned() then raise exception 'Your account is suspended'; end if;
  if not public.is_member(p_chat) or not public.can_send(p_chat)
     or exists (select 1 from public.chats where id = p_chat and is_group) then
    raise exception 'You cannot call this player';
  end if;
  select user_id into other from public.chat_members where chat_id = p_chat and user_id <> auth.uid();
  if other is null then raise exception 'You cannot call this player'; end if;
  if (select count(*) from public.calls where caller = auth.uid() and created_at > now() - interval '5 minutes') >= 10 then
    raise exception 'Too many calls. Wait a few minutes.';
  end if;
  -- Old connection details are not kept.
  update public.calls set status = case status when 'ringing' then 'missed' else 'ended' end, offer = null, answer = null
    where caller = auth.uid() and status in ('ringing','active');
  insert into public.calls (chat_id, caller, callee, video, offer)
    values (p_chat, auth.uid(), other, p_video, p_offer) returning id into new_id;
  perform public.notify(other, 'call', p_chat::text);
  return new_id;
end $$;

create function public.answer_call(p_call bigint, p_answer text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_banned() then raise exception 'Your account is suspended'; end if;
  update public.calls set status = 'active', answer = p_answer
    where id = p_call and callee = auth.uid() and status = 'ringing'
      and created_at > now() - interval '90 seconds' and not public.blocked_with(caller);
  if not found then raise exception 'The call has ended'; end if;
end $$;

create function public.end_call(p_call bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.calls set offer = null, answer = null,
    status = case when status = 'active' then 'ended' when callee = auth.uid() then 'declined' else 'missed' end
    where id = p_call and auth.uid() in (caller, callee) and status in ('ringing','active');
end $$;

-- "Delete chat" clears it for one player only. It comes back if a new message arrives.
create table public.chat_clears (
  user_id uuid not null references public.profiles on delete cascade,
  chat_id uuid not null references public.chats on delete cascade,
  cleared_at timestamptz not null default now(),
  primary key (user_id, chat_id)
);
create table public.hidden_messages (
  user_id uuid not null references public.profiles on delete cascade,
  message_id bigint not null references public.messages on delete cascade,
  primary key (user_id, message_id)
);
alter table public.chat_clears enable row level security;
alter table public.hidden_messages enable row level security;
revoke all on public.chat_clears, public.hidden_messages from anon, authenticated;
grant select on public.chat_clears, public.hidden_messages to authenticated;
create policy own on public.chat_clears for select to authenticated using (user_id = auth.uid());
create policy own on public.hidden_messages for select to authenticated using (user_id = auth.uid());

create function public.clear_chat(p_chat uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(p_chat) then raise exception 'Chat not found'; end if;
  insert into public.chat_clears (user_id, chat_id) values (auth.uid(), p_chat)
    on conflict (user_id, chat_id) do update set cleared_at = now();
  update public.notifications set read = true where user_id = auth.uid() and ref = p_chat::text and not read;
end $$;

create function public.hide_message(p_message bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.hidden_messages (user_id, message_id)
    select auth.uid(), id from public.messages where id = p_message and public.is_member(chat_id)
    on conflict do nothing;
end $$;

create policy not_removed_by_me on public.messages as restrictive for select to authenticated using (
  not exists (select 1 from public.hidden_messages h where h.user_id = auth.uid() and h.message_id = id)
  and not exists (select 1 from public.chat_clears c where c.user_id = auth.uid() and c.chat_id = messages.chat_id
    and messages.created_at <= c.cleared_at));

revoke execute on function public.start_call, public.answer_call, public.end_call, public.clear_chat, public.hide_message from public, anon;
grant execute on function public.start_call, public.answer_call, public.end_call, public.clear_chat, public.hide_message to authenticated;

alter publication supabase_realtime add table public.calls;
commit;
