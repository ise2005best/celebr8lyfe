-- M2 reservations (R-01…R-06, W-11), agreed with the user on 22 Dec:
--
-- - A booking holds its table for a 2-hour slot from the booked time: a table can't take two bookings less than
--   2 hours apart (reservation_clash). Cancelled and no-show bookings don't count.
-- - The table shows as Reserved to all staff from 2 hours before the booked time until the guests are seated, the
--   booking is cancelled, or 1 hour after the booked time if nobody comes (then it's a no-show). While Reserved and
--   free, the table takes no new tabs: its QR page says it's reserved (join_tab) and a waiter can't open it by hand
--   (staff_open_shared_tab); seating the booking opens it. A table already open keeps working.
-- - The reservation manager (and the manager) books, edits and cancels; they, waiters and the manager can seat.
--   Booking, editing and cancelling alert the table's waiter, or every waiter when the table has none.
-- - A booking past its hour with nobody seated is marked no_show by expire_reservations(), which the screens call as
--   they load; until then they treat it as a no-show anyway.

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.tables (id) on delete cascade,
  guest_name text not null check (length(trim(guest_name)) between 1 and 60),
  phone text check (phone is null or phone ~ '^\+[1-9][0-9]{7,14}$'),
  party_size integer not null check (party_size between 1 and 50),
  starts_at timestamptz not null,
  status text not null default 'booked' check (status in ('booked', 'seated', 'cancelled', 'no_show')),
  notes text check (notes is null or length(notes) <= 300),
  created_by_staff_id uuid references public.staff (id) on delete set null,
  seated_at timestamptz,
  cancelled_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reservations_table_time on public.reservations (table_id, starts_at);
create index reservations_time on public.reservations (starts_at);
alter table public.reservations enable row level security;

-- Alerts about a booking clear themselves when it is seated, cancelled or released.
alter table public.alerts add column if not exists reservation_id uuid references public.reservations (id) on delete cascade;

create trigger broadcast_reservations after insert or update or delete on public.reservations
  for each row execute function public.broadcast_change();

-- ── Rules ───────────────────────────────────────────────────────────────────

-- The booking holding a table right now (Reserved): booked, from 2 hours before until 1 hour after its time.
create or replace function public.table_reserved_now(p_table_id uuid) returns uuid
language sql stable set search_path = '' as $$
  select id from public.reservations
  where table_id = p_table_id and status = 'booked'
    and now() between starts_at - interval '2 hours' and starts_at + interval '1 hour'
  order by starts_at
  limit 1
$$;

-- Marks bookings nobody came for as no-shows, and clears their alerts.
create or replace function public.expire_reservations() returns void
language plpgsql set search_path = '' as $$
begin
  with gone as (
    update public.reservations set status = 'no_show', updated_at = now()
    where status = 'booked' and starts_at < now() - interval '1 hour'
    returning id
  )
  update public.alerts set acknowledged_at = now()
  where acknowledged_at is null and reservation_id in (select id from gone);
end
$$;

-- Raises 'reservation_clash: <guest> <HH:MI>' when the table has another live booking less than 2 hours away.
create or replace function public.check_reservation_clash(p_table_id uuid, p_starts_at timestamptz, p_except uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_other public.reservations;
begin
  select * into v_other from public.reservations
  where table_id = p_table_id and id is distinct from p_except
    and (status = 'seated' or (status = 'booked' and starts_at + interval '1 hour' >= now()))
    and starts_at > p_starts_at - interval '2 hours' and starts_at < p_starts_at + interval '2 hours'
  order by starts_at
  limit 1;
  if found then
    raise exception 'reservation_clash: % %', v_other.guest_name,
      to_char(v_other.starts_at at time zone 'Africa/Lagos', 'HH24:MI');
  end if;
end
$$;

-- "Table 4 · 22:30 Sat 31 Dec: Mrs. Bello, party of 6. Birthday."
create or replace function public.reservation_summary(p_res public.reservations) returns text
language sql stable set search_path = '' as $$
  select 'Table ' || t.number || ' · ' ||
         to_char(p_res.starts_at at time zone 'Africa/Lagos', 'HH24:MI Dy DD Mon') || ': ' ||
         p_res.guest_name || ', party of ' || p_res.party_size ||
         coalesce('. ' || nullif(p_res.notes, ''), '')
  from public.tables t where t.id = p_res.table_id
$$;

create or replace function public.reservation_alert(p_res public.reservations, p_prefix text) returns void
language plpgsql set search_path = '' as $$
begin
  insert into public.alerts (type, table_id, reservation_id, target_staff_id, message)
  select 'reservation', t.id, p_res.id, t.assigned_staff_id, p_prefix || public.reservation_summary(p_res)
  from public.tables t where t.id = p_res.table_id;
end
$$;

-- ── Booking, editing, cancelling, seating ──────────────────────────────────

-- R-02: book a table. Returns the booking's id.
create or replace function public.book_reservation(
  p_staff_id uuid, p_table_id uuid, p_guest_name text, p_phone text, p_party_size integer, p_starts_at timestamptz, p_notes text
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_res public.reservations;
begin
  perform public.require_staff(p_staff_id, array['reservation_manager', 'manager']::public.staff_role[]);
  perform public.expire_reservations();
  if p_starts_at + interval '1 hour' < now() then raise exception 'reservation_in_past'; end if;
  -- One booking at a time per table: lock it, then check for a clash.
  perform 1 from public.tables where id = p_table_id for update;
  if not found then raise exception 'table_not_found'; end if;
  perform public.check_reservation_clash(p_table_id, p_starts_at, null);

  insert into public.reservations (table_id, guest_name, phone, party_size, starts_at, notes, created_by_staff_id)
  values (p_table_id, trim(p_guest_name), nullif(trim(p_phone), ''), p_party_size, p_starts_at, nullif(trim(p_notes), ''), p_staff_id)
  returning * into v_res;
  perform public.reservation_alert(v_res, 'New booking. ');
  perform public.audit(p_staff_id, 'reservation.booked', 'reservations', v_res.id,
    jsonb_build_object('table_id', p_table_id, 'starts_at', p_starts_at, 'party_size', p_party_size));
  return v_res.id;
end
$$;

-- R-03: change a booking that hasn't been seated, cancelled or released.
create or replace function public.edit_reservation(
  p_staff_id uuid, p_reservation_id uuid, p_table_id uuid, p_guest_name text, p_phone text, p_party_size integer,
  p_starts_at timestamptz, p_notes text
) returns void
language plpgsql set search_path = '' as $$
declare
  v_old public.reservations;
  v_new public.reservations;
begin
  perform public.require_staff(p_staff_id, array['reservation_manager', 'manager']::public.staff_role[]);
  perform public.expire_reservations();
  select * into v_old from public.reservations where id = p_reservation_id for update;
  if not found then raise exception 'reservation_not_found'; end if;
  if v_old.status <> 'booked' then raise exception 'reservation_not_booked'; end if;
  if p_starts_at + interval '1 hour' < now() then raise exception 'reservation_in_past'; end if;
  perform 1 from public.tables where id = p_table_id for update;
  if not found then raise exception 'table_not_found'; end if;
  perform public.check_reservation_clash(p_table_id, p_starts_at, p_reservation_id);

  update public.reservations
  set table_id = p_table_id, guest_name = trim(p_guest_name), phone = nullif(trim(p_phone), ''),
      party_size = p_party_size, starts_at = p_starts_at, notes = nullif(trim(p_notes), ''), updated_at = now()
  where id = p_reservation_id
  returning * into v_new;

  -- The old alert is out of date: replace it (on the new table's waiter if the table changed).
  update public.alerts set acknowledged_at = now() where reservation_id = p_reservation_id and acknowledged_at is null;
  perform public.reservation_alert(v_new, 'Booking changed. ');
  perform public.audit(p_staff_id, 'reservation.edited', 'reservations', p_reservation_id, jsonb_build_object(
    'from', jsonb_build_object('table_id', v_old.table_id, 'starts_at', v_old.starts_at, 'party_size', v_old.party_size, 'guest_name', v_old.guest_name),
    'to', jsonb_build_object('table_id', v_new.table_id, 'starts_at', v_new.starts_at, 'party_size', v_new.party_size, 'guest_name', v_new.guest_name)));
end
$$;

-- R-03: cancel a booking. The table stops showing Reserved at once, and its waiter is told.
create or replace function public.cancel_reservation(p_staff_id uuid, p_reservation_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_res public.reservations;
begin
  perform public.require_staff(p_staff_id, array['reservation_manager', 'manager']::public.staff_role[]);
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found then raise exception 'reservation_not_found'; end if;
  if v_res.status <> 'booked' then raise exception 'reservation_not_booked'; end if;
  update public.reservations set status = 'cancelled', cancelled_at = now(), updated_at = now()
  where id = p_reservation_id returning * into v_res;
  update public.alerts set acknowledged_at = now() where reservation_id = p_reservation_id and acknowledged_at is null;
  perform public.reservation_alert(v_res, 'Booking cancelled. ');
  perform public.audit(p_staff_id, 'reservation.cancelled', 'reservations', p_reservation_id, '{}'::jsonb);
end
$$;

-- R-04 / W-11: the guests have arrived. Clears Reserved and opens the table (its shared tab), so its QR takes orders.
-- Returns the shared tab's id.
create or replace function public.seat_reservation(p_staff_id uuid, p_reservation_id uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_staff public.staff;
  v_res public.reservations;
  v_table public.tables;
  v_tab_id uuid;
begin
  v_staff := public.require_staff(p_staff_id, array['waiter', 'manager', 'reservation_manager']::public.staff_role[]);
  select * into v_res from public.reservations where id = p_reservation_id for update;
  if not found then raise exception 'reservation_not_found'; end if;
  if v_res.status <> 'booked' then raise exception 'reservation_not_booked'; end if;
  select * into v_table from public.tables where id = v_res.table_id for update;
  -- The party before must have gone (table closed) first, or the new party would land on their shared bill.
  if v_table.status <> 'free' then raise exception 'table_not_free'; end if;

  update public.reservations set status = 'seated', seated_at = now(), updated_at = now() where id = p_reservation_id;
  update public.alerts set acknowledged_at = now() where reservation_id = p_reservation_id and acknowledged_at is null;

  select id into v_tab_id from public.tabs where table_id = v_table.id and type = 'shared' and status = 'open';
  if v_tab_id is null then
    insert into public.tabs (table_id, type) values (v_table.id, 'shared') returning id into v_tab_id;
  end if;
  -- A waiter who seats the party becomes the table's waiter if it had none; the reservation manager doesn't.
  update public.tables
  set status = 'open', opened_at = now(), bill_requested_at = null,
      assigned_staff_id = coalesce(assigned_staff_id, case when v_staff.role in ('waiter', 'manager') then p_staff_id end)
  where id = v_table.id;
  perform public.audit(p_staff_id, 'reservation.seated', 'reservations', p_reservation_id, '{}'::jsonb);
  return v_tab_id;
end
$$;

-- ── Reserved tables take no new tabs ────────────────────────────────────────

create or replace function public.join_tab(p_table_id uuid, p_guest_id uuid, p_type public.tab_type, p_scan_id uuid default null)
returns uuid
language plpgsql set search_path = '' as $$
declare
  v_table public.tables;
  v_tab_id uuid;
begin
  select * into v_table from public.tables where id = p_table_id for update;
  if not found then
    raise exception 'table_not_found';
  end if;
  -- R-06: a reserved table takes no new tabs until a waiter or the reservation manager seats the party.
  if v_table.status = 'free' and public.table_reserved_now(p_table_id) is not null then
    raise exception 'table_reserved';
  end if;

  if p_type = 'shared' then
    select id into v_tab_id from public.tabs
    where table_id = p_table_id and type = 'shared' and status = 'open';
    if v_tab_id is null then
      insert into public.tabs (table_id, type) values (p_table_id, 'shared') returning id into v_tab_id;
    end if;
  else
    insert into public.tabs (table_id, type, owner_guest_id)
    values (p_table_id, 'private', p_guest_id) returning id into v_tab_id;
  end if;

  insert into public.tab_guests (tab_id, guest_id) values (v_tab_id, p_guest_id)
  on conflict (tab_id, guest_id) do update set joined_at = now();

  if v_table.status = 'free' then
    update public.tables set status = 'open', opened_at = now(), bill_requested_at = null where id = p_table_id;
  end if;

  if p_scan_id is not null then
    update public.qr_scans set guest_id = p_guest_id, tab_id = v_tab_id
    where id = p_scan_id and table_id = p_table_id;
  end if;
  return v_tab_id;
end
$$;

create or replace function public.staff_open_shared_tab(p_staff_id uuid, p_table_id uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_table public.tables;
  v_tab_id uuid;
begin
  perform public.require_staff(p_staff_id, array['waiter', 'manager']::public.staff_role[]);
  select * into v_table from public.tables where id = p_table_id for update;
  if not found then
    raise exception 'table_not_found';
  end if;
  -- R-04: a reserved table is opened by seating its booking (seat_reservation), not by hand.
  if v_table.status = 'free' and public.table_reserved_now(p_table_id) is not null then
    raise exception 'table_reserved';
  end if;
  select id into v_tab_id from public.tabs where table_id = p_table_id and type = 'shared' and status = 'open';
  if v_tab_id is null then
    insert into public.tabs (table_id, type) values (p_table_id, 'shared') returning id into v_tab_id;
  end if;
  if v_table.status = 'free' then
    update public.tables
    set status = 'open', opened_at = now(), bill_requested_at = null,
        assigned_staff_id = coalesce(assigned_staff_id, p_staff_id)
    where id = p_table_id;
  end if;
  return v_tab_id;
end
$$;

-- ── Live pings ──────────────────────────────────────────────────────────────

create or replace function public.broadcast_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_topics text[] := '{}';
  v_tab text;
  v_table text;
  v_topic text;
begin
  case tg_table_name
    when 'orders' then
      v_topics := array['floor', 'station:bar', 'station:kitchen', 'order:' || (v_row ->> 'id')];
      if v_row ->> 'tab_id' is not null then
        v_topics := v_topics || ('tab:' || (v_row ->> 'tab_id'));
        -- Everyone at the table: the table's first order holds up every tab there until the waiter confirms it.
        select table_id::text into v_table from public.tabs where id = (v_row ->> 'tab_id')::uuid;
        if v_table is not null then v_topics := v_topics || ('table:' || v_table); end if;
      end if;
    when 'order_lines' then
      select tab_id::text into v_tab from public.orders where id = (v_row ->> 'order_id')::uuid;
      v_topics := array['floor', 'station:' || (v_row ->> 'station'), 'order:' || (v_row ->> 'order_id')];
      if v_tab is not null then v_topics := v_topics || ('tab:' || v_tab); end if;
    when 'payments' then
      v_topics := array['floor'];
      if v_row ->> 'order_id' is not null then v_topics := v_topics || ('order:' || (v_row ->> 'order_id')); end if;
      if v_row ->> 'tab_id' is not null then v_topics := v_topics || ('tab:' || (v_row ->> 'tab_id')); end if;
    when 'tabs' then
      v_topics := array['floor', 'tab:' || (v_row ->> 'id'), 'table:' || (v_row ->> 'table_id')];
    when 'tab_guests' then
      v_topics := array['floor', 'tab:' || (v_row ->> 'tab_id')];
    when 'tables' then
      v_topics := array['floor', 'table:' || (v_row ->> 'id')];
    when 'alerts' then
      -- The guest's phone hears about its own table's and tab's alerts ("Waiter is coming", bill requested).
      v_topics := array['floor'];
      if v_row ->> 'table_id' is not null then v_topics := v_topics || ('table:' || (v_row ->> 'table_id')); end if;
      if v_row ->> 'tab_id' is not null then v_topics := v_topics || ('tab:' || (v_row ->> 'tab_id')); end if;
    when 'voids' then
      v_topics := array['floor'];
    when 'ingredients' then
      -- Stock goes to the waiter tablet and the bar and kitchen (low stock). The menus hear only when an item or a
      -- Create Your Drink choice turns sold out or comes back (I-04), so an order doesn't reload every phone.
      v_topics := array['stock'];
      if tg_op <> 'UPDATE' then
        v_topics := v_topics || 'menu'::text;
      elsif exists (
        select 1 from public.recipe_lines rl
        where rl.ingredient_id = new.id and (old.stock >= rl.quantity) <> (new.stock >= rl.quantity)
      ) then
        v_topics := v_topics || 'menu'::text;
      end if;
    when 'recipe_lines' then
      v_topics := array['stock', 'menu'];
    when 'reservations' then
      -- The reservations screen, the waiter floor (Reserved) and the table's QR page.
      v_topics := array['reservations', 'floor', 'table:' || (v_row ->> 'table_id')];
    else
      -- Menu, Create Your Drink options, Cocktail of the Month.
      v_topics := array['menu'];
  end case;

  foreach v_topic in array v_topics loop
    perform realtime.send(jsonb_build_object('table', tg_table_name), 'changed', v_topic, false);
  end loop;
  return null;
exception when others then
  -- A failed ping must never block a write; screens also refetch on reconnect and on a slow timer.
  return null;
end
$$;

revoke execute on function public.table_reserved_now(uuid) from public, anon, authenticated;
revoke execute on function public.expire_reservations() from public, anon, authenticated;
revoke execute on function public.check_reservation_clash(uuid, timestamptz, uuid) from public, anon, authenticated;
revoke execute on function public.reservation_summary(public.reservations) from public, anon, authenticated;
revoke execute on function public.reservation_alert(public.reservations, text) from public, anon, authenticated;
revoke execute on function public.book_reservation(uuid, uuid, text, text, integer, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.edit_reservation(uuid, uuid, uuid, text, text, integer, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.cancel_reservation(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.seat_reservation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.table_reserved_now(uuid) to service_role;
grant execute on function public.expire_reservations() to service_role;
grant execute on function public.check_reservation_clash(uuid, timestamptz, uuid) to service_role;
grant execute on function public.reservation_summary(public.reservations) to service_role;
grant execute on function public.reservation_alert(public.reservations, text) to service_role;
grant execute on function public.book_reservation(uuid, uuid, text, text, integer, timestamptz, text) to service_role;
grant execute on function public.edit_reservation(uuid, uuid, uuid, text, text, integer, timestamptz, text) to service_role;
grant execute on function public.cancel_reservation(uuid, uuid) to service_role;
grant execute on function public.seat_reservation(uuid, uuid) to service_role;
