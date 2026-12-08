-- The Experience Hub: M1 schema. Source of truth for tables, enums and constraints.
-- Conventions: uuid ids, timestamptz, money as integer kobo, RLS on every table (see the rls migration).
-- `is_sample` marks dummy rows; every sample row is deleted before the 31 Dec launch.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;

-- ── Enums ──────────────────────────────────────────────────────────────────
create type public.staff_role as enum ('waiter', 'bar', 'kitchen', 'manager');
create type public.table_status as enum ('free', 'open', 'bill_requested');
create type public.tab_type as enum ('shared', 'private');
create type public.tab_status as enum ('open', 'closed');
create type public.station as enum ('bar', 'kitchen');
create type public.order_channel as enum ('kiosk', 'table', 'waiter');
create type public.order_status as enum ('awaiting_payment', 'awaiting_confirmation', 'sent', 'completed', 'rejected', 'cancelled');
create type public.line_status as enum ('sent', 'preparing', 'ready', 'served', 'collected', 'removed', 'voided');
create type public.payment_channel as enum ('paystack', 'pos');
create type public.payment_method as enum ('card', 'transfer', 'ussd');
create type public.payment_status as enum ('awaiting', 'paid', 'failed', 'cancelled');
create type public.void_status as enum ('pending', 'approved', 'declined');
create type public.alert_type as enum ('confirm_order', 'ready', 'help', 'bill_request', 'unpaid_kiosk', 'void_request');
create type public.drink_option_type as enum ('base', 'flavour', 'add_on');

-- ── People and floor ───────────────────────────────────────────────────────
create table public.staff (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  role public.staff_role not null,
  pin_hash text not null,
  active boolean not null default true,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.tables (
  id uuid primary key default gen_random_uuid(),
  number integer not null unique check (number > 0),
  section text not null default 'Lounge',
  status public.table_status not null default 'free',
  qr_token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  qr_rotated_at timestamptz,
  assigned_staff_id uuid references public.staff (id) on delete set null,
  opened_at timestamptz,
  bill_requested_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.guests (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  name text not null check (length(trim(name)) > 0),
  whatsapp_opt_in_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Tabs ───────────────────────────────────────────────────────────────────
create table public.tabs (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables (id) on delete cascade,
  type public.tab_type not null,
  status public.tab_status not null default 'open',
  owner_guest_id uuid references public.guests (id) on delete set null,
  split_count integer check (split_count is null or split_count between 1 and 30),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  is_sample boolean not null default false,
  constraint private_tab_has_owner check (type = 'shared' or owner_guest_id is not null)
);
-- One open shared tab per table.
create unique index tabs_one_open_shared_per_table on public.tabs (table_id) where type = 'shared' and status = 'open';
create index tabs_table_open on public.tabs (table_id) where status = 'open';

create table public.tab_guests (
  tab_id uuid not null references public.tabs (id) on delete cascade,
  guest_id uuid not null references public.guests (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (tab_id, guest_id)
);
create index tab_guests_guest on public.tab_guests (guest_id);

create table public.qr_scans (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables (id) on delete cascade,
  qr_token text not null,
  device_id text not null,
  guest_id uuid references public.guests (id) on delete set null,
  tab_id uuid references public.tabs (id) on delete set null,
  scanned_at timestamptz not null default now()
);
create index qr_scans_table_time on public.qr_scans (table_id, scanned_at);

-- ── Menu and Create Your Drink ─────────────────────────────────────────────
create table public.menu_sections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  default_station public.station not null,
  sort_order integer not null default 0,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.menu_sections (id) on delete cascade,
  name text not null,
  description text not null default '',
  ingredients text not null default '',
  story text not null default '',
  price_kobo integer not null check (price_kobo >= 0),
  -- Cloudinary public id. Sample rows may hold a full https URL instead (demo photos only).
  photo_public_id text,
  station public.station,
  available boolean not null default true,
  is_staff_pick boolean not null default false,
  -- M1: fixed best-seller list (1 shows first). M2 ranks by sales with staff picks pinned.
  best_seller_rank integer,
  sort_order integer not null default 0,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index menu_items_section on public.menu_items (section_id, sort_order);

create table public.drink_options (
  id uuid primary key default gen_random_uuid(),
  type public.drink_option_type not null,
  name text not null,
  price_kobo integer not null check (price_kobo >= 0),
  -- Colour used for the glass fill in the builder.
  color text not null default '#c9a84c',
  available boolean not null default true,
  sort_order integer not null default 0,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

-- Each row is one pair that can't share a drink. Checked both ways, stored once.
create table public.drink_option_rules (
  option_id uuid not null references public.drink_options (id) on delete cascade,
  disallowed_option_id uuid not null references public.drink_options (id) on delete cascade,
  primary key (option_id, disallowed_option_id),
  constraint rule_not_self check (option_id <> disallowed_option_id)
);
create unique index drink_option_rules_pair_once on public.drink_option_rules (
  least(option_id, disallowed_option_id), greatest(option_id, disallowed_option_id)
);

create table public.featured_drinks (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  headline text not null,
  start_date date not null,
  end_date date not null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  constraint featured_dates_ordered check (end_date >= start_date),
  constraint featured_no_overlap exclude using gist (daterange(start_date, end_date, '[]') with &&)
);

-- ── Orders ─────────────────────────────────────────────────────────────────
-- Daily order-number counter, per Lagos business date.
create table public.order_counters (
  business_date date primary key,
  last_number integer not null default 0
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number integer not null,
  business_date date not null default (now() at time zone 'Africa/Lagos')::date,
  channel public.order_channel not null,
  status public.order_status not null,
  tab_id uuid references public.tabs (id) on delete cascade,
  guest_id uuid references public.guests (id) on delete set null,
  seat text,
  pay_at_bar boolean not null default false,
  placed_by_staff_id uuid references public.staff (id) on delete set null,
  confirmed_by_staff_id uuid references public.staff (id) on delete set null,
  confirmed_at timestamptz,
  rejected_reason text,
  completed_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  unique (business_date, order_number),
  constraint kiosk_orders_have_no_tab check ((channel = 'kiosk') = (tab_id is null)),
  constraint kiosk_orders_have_seat check (channel <> 'kiosk' or seat is not null),
  constraint pay_at_bar_kiosk_only check (not pay_at_bar or channel = 'kiosk')
);
create index orders_tab on public.orders (tab_id);
create index orders_status_created on public.orders (status, created_at);

create table public.order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  menu_item_id uuid references public.menu_items (id) on delete set null,
  item_name text not null,
  unit_price_kobo integer not null check (unit_price_kobo >= 0),
  quantity integer not null check (quantity > 0),
  station public.station not null,
  status public.line_status not null default 'sent',
  notes text,
  placed_by_guest_id uuid references public.guests (id) on delete set null,
  preparing_at timestamptz,
  ready_at timestamptz,
  served_at timestamptz,
  created_at timestamptz not null default now()
);
create index order_lines_order on public.order_lines (order_id);
create index order_lines_station_active on public.order_lines (station, created_at)
  where status in ('sent', 'preparing', 'ready');

create table public.order_line_options (
  order_line_id uuid not null references public.order_lines (id) on delete cascade,
  drink_option_id uuid references public.drink_options (id) on delete set null,
  option_name text not null,
  option_type public.drink_option_type not null,
  price_kobo integer not null check (price_kobo >= 0),
  -- A deleted option keeps its copied name and price; the key stays unique per drink.
  option_key uuid not null,
  primary key (order_line_id, option_key)
);

create table public.voids (
  id uuid primary key default gen_random_uuid(),
  order_line_id uuid not null unique references public.order_lines (id) on delete cascade,
  reason text not null check (length(trim(reason)) > 0),
  status public.void_status not null default 'pending',
  requested_by_staff_id uuid not null references public.staff (id),
  decided_by_staff_id uuid references public.staff (id),
  manager_note text,
  requested_at timestamptz not null default now(),
  decided_at timestamptz
);

-- ── Payments ───────────────────────────────────────────────────────────────
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  tab_id uuid references public.tabs (id) on delete cascade,
  order_id uuid references public.orders (id) on delete cascade,
  payer_guest_id uuid references public.guests (id) on delete set null,
  amount_kobo integer not null check (amount_kobo > 0),
  service_charge_kobo integer not null default 0 check (service_charge_kobo >= 0),
  channel public.payment_channel not null,
  method public.payment_method,
  status public.payment_status not null default 'awaiting',
  reference text not null,
  checkout_url text,
  transfer_bank text,
  transfer_account text,
  transfer_account_name text,
  expires_at timestamptz,
  confirmed_by_staff_id uuid references public.staff (id) on delete set null,
  paid_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  constraint payment_has_one_target check (num_nonnulls(tab_id, order_id) = 1),
  constraint pos_payment_confirmed_by_staff check (channel <> 'pos' or status <> 'paid' or confirmed_by_staff_id is not null),
  constraint no_service_charge_on_pos check (channel = 'paystack' or service_charge_kobo = 0)
);
-- Paystack references are unique. POS references are typed by staff and may repeat across terminals.
create unique index payments_paystack_reference on public.payments (reference) where channel = 'paystack';
-- One Paystack payment per kiosk order.
create unique index payments_one_paystack_per_order on public.payments (order_id) where channel = 'paystack';
create index payments_tab on public.payments (tab_id);

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references public.payments (id) on delete set null,
  provider_event_key text not null unique,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now()
);

-- ── Alerts and audit ───────────────────────────────────────────────────────
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  type public.alert_type not null,
  table_id uuid references public.tables (id) on delete cascade,
  order_id uuid references public.orders (id) on delete cascade,
  tab_id uuid references public.tabs (id) on delete cascade,
  target_staff_id uuid references public.staff (id) on delete set null,
  message text not null,
  acknowledged_by_staff_id uuid references public.staff (id) on delete set null,
  acknowledged_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index alerts_open on public.alerts (created_at) where acknowledged_at is null;

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_staff_id uuid references public.staff (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ── Membership (dummy in M1, live in M3) ───────────────────────────────────
create table public.members (
  id uuid primary key default gen_random_uuid(),
  guest_id uuid not null unique references public.guests (id) on delete cascade,
  level text not null,
  points_balance integer not null default 0,
  birthday date,
  is_sample boolean not null default false,
  joined_at timestamptz not null default now()
);
