-- Sample content for the M1 build and the 14 Dec stakeholder demo: staff, tables, Create Your Drink options, guests.
-- Every row is is_sample = true and is deleted before the 31 Dec launch.
-- The menu itself is real (supabase/menu.sql, from 17 Dec); the sample menu that used to live here is gone.
-- Run once on an empty database, after the migrations; then supabase/menu.sql, then supabase/demo-floor.sql for live
-- demo activity.
--
-- Staff PINs (sample only):  Tobi 1111 · Chioma 2222 (waiters) · Femi 3333 (bar) · Bisi 4444 (kitchen) · Kemi 9999 (manager)
--                            Seyi 5555 (reservation manager, M2)

begin;

-- ── Staff ──────────────────────────────────────────────────────────────────
insert into public.staff (id, name, role, pin_hash, is_sample) values
  ('00000000-0000-4000-a000-000000000001', 'Tobi',   'waiter',  extensions.crypt('1111', extensions.gen_salt('bf')), true),
  ('00000000-0000-4000-a000-000000000002', 'Chioma', 'waiter',  extensions.crypt('2222', extensions.gen_salt('bf')), true),
  ('00000000-0000-4000-a000-000000000003', 'Femi',   'bar',     extensions.crypt('3333', extensions.gen_salt('bf')), true),
  ('00000000-0000-4000-a000-000000000004', 'Bisi',   'kitchen', extensions.crypt('4444', extensions.gen_salt('bf')), true),
  ('00000000-0000-4000-a000-000000000005', 'Kemi',   'manager', extensions.crypt('9999', extensions.gen_salt('bf')), true),
  ('00000000-0000-4000-a000-000000000006', 'Seyi',   'reservation_manager', extensions.crypt('5555', extensions.gen_salt('bf')), true);

-- ── Tables (fixed sample QR tokens so demo links stay stable) ──────────────
insert into public.tables (number, section, qr_token, assigned_staff_id, is_sample)
select n,
       case when n <= 6 then 'Lounge' when n <= 9 then 'Rooftop' else 'VIP' end,
       'sample-table-' || lpad(n::text, 2, '0'),
       case when n <= 6 then '00000000-0000-4000-a000-000000000001'::uuid else '00000000-0000-4000-a000-000000000002'::uuid end,
       true
from generate_series(1, 12) n;

-- ── Create Your Drink options ──────────────────────────────────────────────
insert into public.drink_options (type, name, price_kobo, color, sort_order, is_sample) values
  ('base', 'Vodka',            300000, '#dfe6ea', 1, true),
  ('base', 'Gin',              300000, '#d6e4da', 2, true),
  ('base', 'White Rum',        300000, '#efe8d8', 3, true),
  ('base', 'Tequila',          400000, '#eed9a0', 4, true),
  ('base', 'Bourbon',          450000, '#b8692a', 5, true),
  ('base', 'No spirit',             0, '#e9e9e9', 6, true),
  ('flavour', 'Passion fruit',  50000, '#f2b705', 1, true),
  ('flavour', 'Lime',           50000, '#9ccc3d', 2, true),
  ('flavour', 'Mango',          50000, '#ffad42', 3, true),
  ('flavour', 'Pineapple',      50000, '#f4d03f', 4, true),
  ('flavour', 'Watermelon',     50000, '#ff6b7a', 5, true),
  ('flavour', 'Hibiscus',       60000, '#a4133c', 6, true),
  ('flavour', 'Ginger',         50000, '#d9a55b', 7, true),
  ('flavour', 'Cream',          80000, '#f4ecdd', 8, true),
  ('flavour', 'Coffee',         70000, '#4b2e1e', 9, true),
  ('add_on', 'Extra shot',     150000, '#ffffff', 1, true),
  ('add_on', 'Soda top',        50000, '#ffffff', 2, true),
  ('add_on', 'Fresh mint',      30000, '#4caf50', 3, true),
  ('add_on', 'Chilli rim',      30000, '#d32f2f', 4, true),
  ('add_on', 'Honey',           40000, '#e6a817', 5, true),
  ('add_on', 'Gold shimmer',   200000, '#c9a84c', 6, true);

-- Blocked pairs: citrus curdles cream; a mocktail can't take an extra shot.
insert into public.drink_option_rules (option_id, disallowed_option_id)
select a.id, b.id
from (values ('Lime', 'Cream'), ('Pineapple', 'Cream'), ('Passion fruit', 'Cream'),
             ('Watermelon', 'Coffee'), ('No spirit', 'Extra shot')) as r(a, b)
join public.drink_options a on a.name = r.a
join public.drink_options b on b.name = r.b;

-- ── Sample guests and members (membership is dummy until real points start at launch, M2) ───────────────
insert into public.guests (phone, name, is_sample) values
  ('+2348000000101', 'Ada', true),
  ('+2348000000102', 'Tunde', true),
  ('+2348000000103', 'Zainab', true),
  ('+2348000000104', 'Kelechi', true),
  ('+2348000000105', 'Seyi', true),
  ('+2348000000106', 'Ifeoma', true);

insert into public.members (guest_id, level, points_balance, is_sample, joined_at)
select g.id, m.level, m.points, true, now() - (m.days || ' days')::interval
from (values ('+2348000000101', 'Gold', 2450, 120), ('+2348000000102', 'Black', 9800, 400),
             ('+2348000000103', 'Classic', 320, 14), ('+2348000000106', 'Gold', 3100, 210)) as m(phone, level, points, days)
join public.guests g on g.phone = m.phone;

commit;
