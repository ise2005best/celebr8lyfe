-- Bookings on a busy night (22 Dec, code review of M2 with the user: 60+ guests, every table booked, walk-ins
-- waiting). Run after 20261222000700_reservations.sql.
--
-- 1. Booking alerts survive the table freeing. settle_table and close_table marked every open alert on a freed table
--    as handled, so a "New booking" sent while the walk-ins were still paying vanished unseen. Only seating,
--    cancelling or a no-show clears a booking's alerts now.
-- 2. A booking isn't a no-show while its table is still occupied. A party that arrives on time can't be seated until
--    the guests before have gone (table_not_free), so the hour's grace runs from whichever is later: the booked time
--    or the moment the table last freed. Until then the booking keeps holding the table (Reserved, its QR closed to
--    walk-ins) and stays on the waiter's Due now.
-- 3. A booking is seated only once it holds its table (from 2 hours before its time), so a mis-tap can't open a table
--    hours early (reservation_too_early).
-- 4. A booking can't be made for a time already past (reservation_in_past). Changing a booking may keep its own time
--    even once that has passed, so a party still waiting can be moved to a table that has freed.

-- ── 1. Freed tables keep their booking alerts ──────────────────────────────

create or replace function public.settle_table(p_table_id uuid) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_unsettled integer;
begin
  update public.tabs set status = 'closed', closed_at = now()
  where table_id = p_table_id and status = 'open'
    and public.tab_balance(id) = 0 and public.tab_total(id) > 0;
  -- A paid, closed tab's alerts need nobody.
  update public.alerts set acknowledged_at = now()
  where acknowledged_at is null and tab_id in (select id from public.tabs where table_id = p_table_id and status = 'closed');

  select count(*) into v_unsettled from public.tabs
  where table_id = p_table_id and status = 'open' and public.tab_balance(id) <> 0;

  if v_unsettled = 0 and exists (
    select 1 from public.tabs where table_id = p_table_id and status = 'closed' and closed_at > now() - interval '1 minute'
  ) then
    update public.tabs set status = 'closed', closed_at = now() where table_id = p_table_id and status = 'open';
    update public.tables set status = 'free', opened_at = null, bill_requested_at = null where id = p_table_id;
    -- The table is free: everything about the party that left is done. Bookings for the table are not.
    update public.alerts set acknowledged_at = now()
    where table_id = p_table_id and acknowledged_at is null and reservation_id is null;
    return true;
  end if;
  return false;
end
$$;

create or replace function public.close_table(p_staff_id uuid, p_table_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform public.require_staff(p_staff_id, array['waiter', 'manager']::public.staff_role[]);
  perform 1 from public.tables where id = p_table_id for update;
  if exists (select 1 from public.tabs where table_id = p_table_id and status = 'open' and public.tab_balance(id) <> 0) then
    raise exception 'table_has_balance';
  end if;
  update public.tabs set status = 'closed', closed_at = now() where table_id = p_table_id and status = 'open';
  update public.tables set status = 'free', opened_at = null, bill_requested_at = null where id = p_table_id;
  update public.alerts set acknowledged_at = now(), acknowledged_by_staff_id = p_staff_id
  where table_id = p_table_id and acknowledged_at is null and reservation_id is null;
  perform public.audit(p_staff_id, 'table.closed', 'tables', p_table_id);
end
$$;

-- ── 2. No no-show while the table is occupied ──────────────────────────────

-- When a booked party's hour of grace ends: 1 hour after the later of its time and the moment its table last freed.
-- Null while the table is still occupied (the party is waiting for it).
create or replace function public.reservation_release_at(p_res public.reservations) returns timestamptz
language sql stable set search_path = '' as $$
  select case when t.status <> 'free' then null
         else greatest(p_res.starts_at, coalesce((select max(closed_at) from public.tabs where table_id = t.id), p_res.starts_at))
              + interval '1 hour' end
  from public.tables t where t.id = p_res.table_id
$$;

-- The booking holding a table right now (Reserved): booked, from 2 hours before its time until it's released.
create or replace function public.table_reserved_now(p_table_id uuid) returns uuid
language sql stable set search_path = '' as $$
  select r.id from public.reservations r
  where r.table_id = p_table_id and r.status = 'booked'
    and now() >= r.starts_at - interval '2 hours'
    and coalesce(now() <= public.reservation_release_at(r), true)
  order by r.starts_at
  limit 1
$$;

-- Marks bookings nobody came for as no-shows, and clears their alerts. A booking whose table is still occupied waits.
create or replace function public.expire_reservations() returns void
language plpgsql set search_path = '' as $$
begin
  with gone as (
    update public.reservations r set status = 'no_show', updated_at = now()
    where r.status = 'booked' and r.starts_at < now() - interval '1 hour'
      and now() > public.reservation_release_at(r)
    returning id
  )
  update public.alerts set acknowledged_at = now()
  where acknowledged_at is null and reservation_id in (select id from gone);
end
$$;

-- Raises 'reservation_clash: <guest> <HH:MI>' when the table has another live booking less than 2 hours away. Callers
-- run expire_reservations() first, so a booking still 'booked' is live (on time, or waiting for its table).
create or replace function public.check_reservation_clash(p_table_id uuid, p_starts_at timestamptz, p_except uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_other public.reservations;
begin
  select * into v_other from public.reservations
  where table_id = p_table_id and id is distinct from p_except and status in ('booked', 'seated')
    and starts_at > p_starts_at - interval '2 hours' and starts_at < p_starts_at + interval '2 hours'
  order by starts_at
  limit 1;
  if found then
    raise exception 'reservation_clash: % %', v_other.guest_name,
      to_char(v_other.starts_at at time zone 'Africa/Lagos', 'HH24:MI');
  end if;
end
$$;

-- ── 3 and 4. Booking, changing and seating ─────────────────────────────────

create or replace function public.book_reservation(
  p_staff_id uuid, p_table_id uuid, p_guest_name text, p_phone text, p_party_size integer, p_starts_at timestamptz, p_notes text
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_res public.reservations;
begin
  perform public.require_staff(p_staff_id, array['reservation_manager', 'manager']::public.staff_role[]);
  perform public.expire_reservations();
  if p_starts_at < now() then raise exception 'reservation_in_past'; end if;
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
  -- A new time must be still to come; keeping the booking's own time is fine (moving a waiting party to another table).
  if p_starts_at < now() and p_starts_at <> v_old.starts_at then raise exception 'reservation_in_past'; end if;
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
  -- Only once the booking holds its table: a tap hours early would open the table to anyone.
  if now() < v_res.starts_at - interval '2 hours' then raise exception 'reservation_too_early'; end if;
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

revoke execute on function public.reservation_release_at(public.reservations) from public, anon, authenticated;
grant execute on function public.reservation_release_at(public.reservations) to service_role;
