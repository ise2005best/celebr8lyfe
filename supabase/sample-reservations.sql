-- Sample reservations (M2, R-01…R-06) for the reservations screen and the waiter floor, until real bookings come in.
-- Every row is is_sample = true and is deleted before the 31 Dec launch. Run after seed.sql and menu.sql, and after
-- migrations 20261222000600 and 20261222000700. Re-running replaces the sample bookings, timed from now so a demo
-- always shows a table Reserved (Table 4, in 30 minutes), one due later (Table 7), one tomorrow, a cancelled one and a
-- no-show. Adds the sample reservation manager (Seyi, PIN 5555) if seed.sql ran before she was added.

begin;

insert into public.staff (id, name, role, pin_hash, is_sample) values
  ('00000000-0000-4000-a000-000000000006', 'Seyi', 'reservation_manager', extensions.crypt('5555', extensions.gen_salt('bf')), true)
on conflict (id) do nothing;

delete from public.reservations where is_sample;

insert into public.reservations (table_id, guest_name, phone, party_size, starts_at, status, notes, created_by_staff_id, is_sample)
select t.id, v.guest, v.phone, v.party, date_trunc('minute', now()) + v.offset_by, v.status, v.notes,
       '00000000-0000-4000-a000-000000000006', true
from (values
  (4,  'Mrs. Bello',  '+2348094412201', 6, interval '30 minutes', 'booked',    'Birthday. Cake at midnight, please dim the lights.'),
  (7,  'Dayo K.',     null,             4, interval '3 hours',    'booked',    null),
  (1,  'Okonkwo',     '+2348031234567', 8, interval '26 hours',   'booked',    'Bottle service ready'),
  (9,  'Bassey',      null,             4, interval '-3 hours',   'no_show',   null),
  (2,  'Okafor',      null,             2, interval '5 hours',    'cancelled', null)
) as v (table_number, guest, phone, party, offset_by, status, notes)
join public.tables t on t.number = v.table_number;

commit;
