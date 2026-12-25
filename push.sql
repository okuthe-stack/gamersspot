-- GamersSpot phone notifications. Run once, AFTER story-reply.sql. It runs all or nothing.
create extension if not exists pg_net;

begin;
-- One row per phone or browser that asked for notifications.
create table public.push_subscriptions (
  endpoint text primary key check (length(endpoint) < 1000 and endpoint ~
    '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'),
  user_id uuid not null references public.profiles on delete cascade,
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 16 and 40),
  created_at timestamptz not null default now()
);
create index on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
create policy own on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy remove on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- A phone belongs to whoever is signed in on it now, so saving moves it to that player.
create function public.save_push(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end $$;
revoke execute on function public.save_push from public, anon;
grant execute on function public.save_push to authenticated;

-- Marks which notifications have been sent, so none is sent twice.
alter table public.notifications add column pushed_at timestamptz;
update public.notifications set pushed_at = now();

-- What the "push" Edge Function is allowed to do with these tables.
grant select, delete on public.push_subscriptions to service_role;
grant select, update on public.notifications to service_role;
grant select on public.profiles to service_role;

create function public.send_push() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.push_subscriptions where user_id = new.user_id) then
    perform net.http_post(
      url := 'https://ucqlhouvpljfruwbqtsj.supabase.co/functions/v1/push',
      body := jsonb_build_object('id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb);
  end if;
  return new;
exception when others then
  return new;  -- A failed phone alert must never stop a message or invite.
end $$;
revoke execute on function public.send_push from public, anon, authenticated;
create trigger send_push after insert on public.notifications for each row execute function public.send_push();
commit;
