-- W-03 / W-04: web push for waiter alerts, so an alert reaches the waiter's iPad even when the app is closed or the
-- screen is locked. Each signed-in waiter tablet that turns notifications on stores its push subscription here.
-- The server sends one push per alert and marks it pushed_at, claiming each alert once so two servers never send
-- the same alert twice. Only the server (secret key) reads or writes these rows.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  staff_id uuid not null references public.staff (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index push_subscriptions_staff on public.push_subscriptions (staff_id);
alter table public.push_subscriptions enable row level security;

alter table public.alerts add column if not exists pushed_at timestamptz;
-- Alerts from before push existed are never pushed.
update public.alerts set pushed_at = created_at where pushed_at is null;
create index if not exists alerts_unpushed on public.alerts (created_at) where pushed_at is null;
