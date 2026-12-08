-- The Experience Hub: business rules as Postgres functions.
-- Server actions call these with the service role, after checking who is acting.
-- Each function runs in one transaction, so a rule can never be half-applied.
-- Client roles (anon, authenticated) cannot execute any of them (see the end of this file).

-- ── Helpers ────────────────────────────────────────────────────────────────
create or replace function public.lagos_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Africa/Lagos')::date
$$;

create or replace function public.naira(p_kobo bigint) returns text
language sql immutable set search_path = '' as $$
  select '₦' || to_char(p_kobo / 100.0, 'FM999,999,999,990') ||
         case when p_kobo % 100 <> 0 then '.' || lpad((abs(p_kobo) % 100)::text, 2, '0') else '' end
$$;

create or replace function public.next_order_number() returns integer
language plpgsql set search_path = '' as $$
declare
  v_number integer;
begin
  insert into public.order_counters as c (business_date, last_number)
  values (public.lagos_today(), 1)
  on conflict (business_date) do update set last_number = c.last_number + 1
  returning c.last_number into v_number;
  return v_number;
end
$$;

create or replace function public.audit(p_actor uuid, p_action text, p_entity text, p_entity_id uuid, p_data jsonb default '{}'::jsonb)
returns void
language sql set search_path = '' as $$
  insert into public.audit_log (actor_staff_id, action, entity, entity_id, data)
  values (p_actor, p_action, p_entity, p_entity_id, coalesce(p_data, '{}'::jsonb))
$$;

-- Raises unless the staff member is active and has one of the roles.
create or replace function public.require_staff(p_staff_id uuid, p_roles public.staff_role[])
returns public.staff
language plpgsql stable set search_path = '' as $$
declare
  v_staff public.staff;
begin
  select * into v_staff from public.staff where id = p_staff_id and active;
  if not found or not (v_staff.role = any (p_roles)) then
    raise exception 'staff_not_allowed';
  end if;
  return v_staff;
end
$$;

create or replace function public.verify_staff_pin(p_staff_id uuid, p_pin text) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.staff
    where id = p_staff_id and active and pin_hash = extensions.crypt(p_pin, pin_hash)
  )
$$;

-- ── Money ──────────────────────────────────────────────────────────────────
-- A line counts on the bill unless it was removed or voided, or its order was rejected or cancelled.
create or replace function public.order_total(p_order_id uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum(l.unit_price_kobo::bigint * l.quantity), 0)
  from public.order_lines l
  where l.order_id = p_order_id and l.status not in ('removed', 'voided')
$$;

create or replace function public.tab_total(p_tab_id uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum(l.unit_price_kobo::bigint * l.quantity), 0)
  from public.order_lines l
  join public.orders o on o.id = l.order_id
  where o.tab_id = p_tab_id
    and o.status not in ('rejected', 'cancelled')
    and l.status not in ('removed', 'voided')
$$;

create or replace function public.tab_paid(p_tab_id uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum(amount_kobo::bigint), 0)
  from public.payments where tab_id = p_tab_id and status = 'paid'
$$;

create or replace function public.tab_balance(p_tab_id uuid) returns bigint
language sql stable set search_path = '' as $$
  select public.tab_total(p_tab_id) - public.tab_paid(p_tab_id)
$$;

-- Equal split in kobo: every payer pays the floor share, the last payer also takes the remainder.
create or replace function public.split_amounts(p_balance bigint, p_count integer) returns bigint[]
language plpgsql immutable set search_path = '' as $$
declare
  v_share bigint;
  v_result bigint[] := '{}';
begin
  if p_count is null or p_count < 1 then
    raise exception 'bad_split_count';
  end if;
  v_share := p_balance / p_count;
  for i in 1 .. p_count - 1 loop
    v_result := v_result || v_share;
  end loop;
  return v_result || (p_balance - v_share * (p_count - 1));
end
$$;

-- ── Guests and tabs ────────────────────────────────────────────────────────
-- The phone number is the identity; the latest name replaces the old one.
create or replace function public.upsert_guest(p_phone text, p_name text) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
begin
  insert into public.guests (phone, name) values (p_phone, trim(p_name))
  on conflict (phone) do update set name = excluded.name, updated_at = now()
  returning id into v_id;
  return v_id;
end
$$;

-- Records a QR page open. Returns null for an unknown or reissued token.
create or replace function public.record_qr_scan(p_token text, p_device_id text) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_table_id uuid;
  v_scan_id uuid;
begin
  select id into v_table_id from public.tables where qr_token = p_token;
  if v_table_id is null then
    return null;
  end if;
  insert into public.qr_scans (table_id, qr_token, device_id)
  values (v_table_id, p_token, left(p_device_id, 64))
  returning id into v_scan_id;
  return v_scan_id;
end
$$;

-- Joins the table's shared tab (creating it if needed) or opens a private tab.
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

-- A waiter opens (or reuses) a table's shared tab, e.g. to order for guests without phones.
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

-- Closes settled tabs; frees the table once every open tab is at zero.
create or replace function public.settle_table(p_table_id uuid) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_unsettled integer;
begin
  update public.tabs set status = 'closed', closed_at = now()
  where table_id = p_table_id and status = 'open'
    and public.tab_balance(id) = 0 and public.tab_total(id) > 0;

  select count(*) into v_unsettled from public.tabs
  where table_id = p_table_id and status = 'open' and public.tab_balance(id) <> 0;

  if v_unsettled = 0 and exists (
    select 1 from public.tabs where table_id = p_table_id and status = 'closed' and closed_at > now() - interval '1 minute'
  ) then
    update public.tabs set status = 'closed', closed_at = now() where table_id = p_table_id and status = 'open';
    update public.tables set status = 'free', opened_at = null, bill_requested_at = null where id = p_table_id;
    return true;
  end if;
  return false;
end
$$;

-- Waiter closes a table by hand (e.g. guests left without ordering). Only at zero balance.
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
  where table_id = p_table_id and acknowledged_at is null;
  perform public.audit(p_staff_id, 'table.closed', 'tables', p_table_id);
end
$$;

-- ── Ordering ───────────────────────────────────────────────────────────────
-- p: { channel, guest_id?, tab_id?, seat?, pay_at_bar?, staff_id?,
--      lines: [{ menu_item_id?, quantity, notes?, option_ids?: uuid[] }] }
-- Names and prices are read from the menu here and copied onto the lines; client prices are never trusted.
create or replace function public.place_order(p jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_channel public.order_channel := (p ->> 'channel')::public.order_channel;
  v_guest uuid := nullif(p ->> 'guest_id', '')::uuid;
  v_staff uuid := nullif(p ->> 'staff_id', '')::uuid;
  v_pay_at_bar boolean := coalesce((p ->> 'pay_at_bar')::boolean, false);
  v_seat text := nullif(trim(p ->> 'seat'), '');
  v_tab public.tabs;
  v_table public.tables;
  v_status public.order_status;
  v_order_id uuid;
  v_number integer;
  v_line jsonb;
  v_item record;
  v_qty integer;
  v_line_id uuid;
  v_option_ids uuid[];
  v_price integer;
  v_name text;
  v_conflict text;
  v_total bigint;
begin
  if jsonb_typeof(p -> 'lines') is distinct from 'array' or jsonb_array_length(p -> 'lines') = 0 then
    raise exception 'empty_order';
  end if;
  if jsonb_array_length(p -> 'lines') > 60 then
    raise exception 'too_many_lines';
  end if;

  if v_channel = 'kiosk' then
    if v_guest is null then raise exception 'guest_required'; end if;
    if v_seat is null then raise exception 'seat_required'; end if;
    v_status := case when v_pay_at_bar then 'sent' else 'awaiting_payment' end::public.order_status;
  else
    select * into v_tab from public.tabs where id = nullif(p ->> 'tab_id', '')::uuid for update;
    if not found or v_tab.status <> 'open' then
      raise exception 'tab_not_open';
    end if;
    select * into v_table from public.tables where id = v_tab.table_id for update;
    v_pay_at_bar := false;
    v_seat := null;

    if v_channel = 'waiter' then
      perform public.require_staff(v_staff, array['waiter', 'manager']::public.staff_role[]);
      v_status := 'sent';
    else
      if v_guest is null or not exists (
        select 1 from public.tab_guests where tab_id = v_tab.id and guest_id = v_guest
      ) then
        raise exception 'guest_not_on_tab';
      end if;
      -- A table's first order waits for the waiter. Once one order at this table is confirmed, later orders go straight through.
      if exists (
        select 1 from public.orders o join public.tabs t on t.id = o.tab_id
        where t.table_id = v_table.id and t.status = 'open' and o.status in ('sent', 'completed')
      ) then
        v_status := 'sent';
      else
        v_status := 'awaiting_confirmation';
      end if;
    end if;
  end if;

  v_number := public.next_order_number();
  insert into public.orders (order_number, channel, status, tab_id, guest_id, seat, pay_at_bar, placed_by_staff_id)
  values (v_number, v_channel, v_status, v_tab.id, v_guest, v_seat, v_pay_at_bar,
          case when v_channel = 'waiter' then v_staff end)
  returning id into v_order_id;

  for v_line in select value from jsonb_array_elements(p -> 'lines') loop
    v_qty := coalesce((v_line ->> 'quantity')::integer, 1);
    if v_qty < 1 or v_qty > 50 then
      raise exception 'bad_quantity';
    end if;

    if nullif(v_line ->> 'menu_item_id', '') is not null then
      select mi.id, mi.name, mi.price_kobo, coalesce(mi.station, ms.default_station) as station
      into v_item
      from public.menu_items mi join public.menu_sections ms on ms.id = mi.section_id
      where mi.id = (v_line ->> 'menu_item_id')::uuid and mi.available;
      if not found then
        raise exception 'item_unavailable';
      end if;
      insert into public.order_lines (order_id, menu_item_id, item_name, unit_price_kobo, quantity, station, notes, placed_by_guest_id)
      values (v_order_id, v_item.id, v_item.name, v_item.price_kobo, v_qty, v_item.station,
              nullif(left(trim(v_line ->> 'notes'), 200), ''), v_guest);
    else
      -- Create Your Drink: exactly one base, every option available, no blocked pair (checked both ways).
      select array_agg(distinct x::uuid) into v_option_ids
      from jsonb_array_elements_text(coalesce(v_line -> 'option_ids', '[]'::jsonb)) x;
      if v_option_ids is null then
        raise exception 'empty_custom_drink';
      end if;
      if cardinality(v_option_ids) > 10 then
        raise exception 'too_many_options';
      end if;
      if (select count(*) from public.drink_options where id = any (v_option_ids) and available) <> cardinality(v_option_ids) then
        raise exception 'option_unavailable';
      end if;
      if (select count(*) from public.drink_options where id = any (v_option_ids) and type = 'base') <> 1 then
        raise exception 'custom_drink_needs_one_base';
      end if;
      select a.name || ' + ' || b.name into v_conflict
      from public.drink_option_rules r
      join public.drink_options a on a.id = r.option_id
      join public.drink_options b on b.id = r.disallowed_option_id
      where r.option_id = any (v_option_ids) and r.disallowed_option_id = any (v_option_ids)
      limit 1;
      if v_conflict is not null then
        raise exception 'blocked_combination: %', v_conflict;
      end if;

      select sum(price_kobo) into v_price from public.drink_options where id = any (v_option_ids);
      select 'Create Your Drink · ' || name into v_name from public.drink_options where id = any (v_option_ids) and type = 'base';
      insert into public.order_lines (order_id, menu_item_id, item_name, unit_price_kobo, quantity, station, notes, placed_by_guest_id)
      values (v_order_id, null, v_name, v_price, v_qty, 'bar', nullif(left(trim(v_line ->> 'notes'), 200), ''), v_guest)
      returning id into v_line_id;
      insert into public.order_line_options (order_line_id, drink_option_id, option_name, option_type, price_kobo, option_key)
      select v_line_id, d.id, d.name, d.type, d.price_kobo, d.id
      from public.drink_options d where d.id = any (v_option_ids);
    end if;
  end loop;

  v_total := public.order_total(v_order_id);

  if v_status = 'awaiting_confirmation' then
    insert into public.alerts (type, table_id, order_id, tab_id, target_staff_id, message)
    values ('confirm_order', v_table.id, v_order_id, v_tab.id, v_table.assigned_staff_id,
            'Table ' || v_table.number || ': confirm first order #' || v_number);
  end if;
  if v_channel = 'kiosk' and v_pay_at_bar then
    insert into public.alerts (type, order_id, message)
    values ('unpaid_kiosk', v_order_id, 'Kiosk #' || v_number || ' pays at the bar: ' || public.naira(v_total));
  end if;

  return jsonb_build_object('order_id', v_order_id, 'order_number', v_number, 'status', v_status, 'total_kobo', v_total);
end
$$;

-- Waiter confirms or rejects a table's first order.
create or replace function public.confirm_first_order(p_staff_id uuid, p_order_id uuid, p_accept boolean, p_reason text default null)
returns void
language plpgsql set search_path = '' as $$
declare
  v_order public.orders;
begin
  perform public.require_staff(p_staff_id, array['waiter', 'manager']::public.staff_role[]);
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.status <> 'awaiting_confirmation' then
    raise exception 'order_not_awaiting_confirmation';
  end if;
  if p_accept then
    update public.orders set status = 'sent', confirmed_by_staff_id = p_staff_id, confirmed_at = now() where id = p_order_id;
  else
    update public.orders
    set status = 'rejected', confirmed_by_staff_id = p_staff_id, confirmed_at = now(),
        rejected_reason = coalesce(nullif(trim(p_reason), ''), 'Please speak to your waiter.')
    where id = p_order_id;
    update public.order_lines set status = 'removed' where order_id = p_order_id;
  end if;
  update public.alerts set acknowledged_at = now(), acknowledged_by_staff_id = p_staff_id
  where order_id = p_order_id and type = 'confirm_order' and acknowledged_at is null;
end
$$;

-- Marks an order completed once every line is finished.
create or replace function public.refresh_order_completion(p_order_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1 from public.order_lines where order_id = p_order_id and status in ('sent', 'preparing', 'ready')
  ) then
    update public.orders
    set status = case when exists (
          select 1 from public.order_lines where order_id = p_order_id and status in ('served', 'collected')
        ) then 'completed' else 'cancelled' end::public.order_status,
        completed_at = now()
    where id = p_order_id and status = 'sent';
  end if;
end
$$;

-- Station and waiter line updates.
-- Stations: sent → preparing → ready, and ready → collected for kiosk pickups. Waiters: → served.
create or replace function public.set_line_status(p_staff_id uuid, p_line_ids uuid[], p_status public.line_status)
returns integer
language plpgsql set search_path = '' as $$
declare
  v_staff public.staff;
  v_line record;
  v_count integer := 0;
  v_ready_groups jsonb := '{}'::jsonb;
  v_key text;
  v_order public.orders;
  v_table public.tables;
  v_label text;
begin
  v_staff := public.require_staff(p_staff_id, array['waiter', 'bar', 'kitchen', 'manager']::public.staff_role[]);
  if p_status not in ('preparing', 'ready', 'served', 'collected') then
    raise exception 'bad_status';
  end if;
  if p_status in ('preparing', 'ready', 'collected') and v_staff.role = 'waiter' then
    raise exception 'staff_not_allowed';
  end if;
  if p_status = 'served' and v_staff.role in ('bar', 'kitchen') then
    raise exception 'staff_not_allowed';
  end if;

  for v_line in
    select l.*, o.channel, o.seat, o.status as order_status
    from public.order_lines l join public.orders o on o.id = l.order_id
    where l.id = any (p_line_ids)
    for update of l
  loop
    if v_line.order_status <> 'sent' then
      continue;
    end if;
    if v_staff.role in ('bar', 'kitchen') and v_line.station::text <> v_staff.role::text then
      raise exception 'wrong_station';
    end if;
    if p_status = 'preparing' and v_line.status <> 'sent' then continue; end if;
    if p_status = 'ready' and v_line.status not in ('sent', 'preparing') then continue; end if;
    if p_status = 'collected' and (v_line.status <> 'ready' or v_line.channel <> 'kiosk') then continue; end if;
    if p_status = 'served' and v_line.status not in ('sent', 'preparing', 'ready') then continue; end if;

    update public.order_lines
    set status = p_status,
        preparing_at = case when p_status = 'preparing' then now() else preparing_at end,
        ready_at = case when p_status = 'ready' then now() else ready_at end,
        served_at = case when p_status in ('served', 'collected') then now() else served_at end
    where id = v_line.id;
    v_count := v_count + 1;

    -- Ready alerts the waiter, except kiosk drinks collected at the bar.
    if p_status = 'ready' and not (v_line.channel = 'kiosk' and v_line.seat = 'bar' and v_line.station = 'bar') then
      v_ready_groups := v_ready_groups || jsonb_build_object(v_line.order_id::text || ':' || v_line.station::text, true);
    end if;
  end loop;

  for v_key in select jsonb_object_keys(v_ready_groups) loop
    select * into v_order from public.orders where id = split_part(v_key, ':', 1)::uuid;
    if v_order.channel = 'kiosk' then
      v_label := 'Kiosk #' || v_order.order_number ||
                 case when v_order.seat = 'bar' then ', at the bar' else ', Table ' || v_order.seat end;
      select * into v_table from public.tables where number::text = v_order.seat;
    else
      select t.* into v_table from public.tables t join public.tabs tb on tb.table_id = t.id where tb.id = v_order.tab_id;
      v_label := 'Table ' || v_table.number;
    end if;
    insert into public.alerts (type, table_id, order_id, tab_id, target_staff_id, message)
    values ('ready', v_table.id, v_order.id, v_order.tab_id, v_table.assigned_staff_id,
            v_label || ' ' || case when split_part(v_key, ':', 2) = 'bar' then 'drinks' else 'food' end || ' ready');
  end loop;

  for v_line in select distinct order_id from public.order_lines where id = any (p_line_ids) loop
    perform public.refresh_order_completion(v_line.order_id);
  end loop;
  return v_count;
end
$$;

-- A guest removes their own line, only before the station starts it.
create or replace function public.guest_remove_line(p_guest_id uuid, p_line_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_line record;
begin
  select l.*, o.tab_id into v_line
  from public.order_lines l join public.orders o on o.id = l.order_id
  where l.id = p_line_id for update of l;
  if not found or v_line.placed_by_guest_id is distinct from p_guest_id
     or not exists (select 1 from public.tab_guests where tab_id = v_line.tab_id and guest_id = p_guest_id) then
    raise exception 'line_not_yours';
  end if;
  if v_line.status <> 'sent' then
    raise exception 'line_already_started';
  end if;
  update public.order_lines set status = 'removed' where id = p_line_id;
  perform public.refresh_order_completion(v_line.order_id);
  update public.orders set status = 'cancelled'
  where id = v_line.order_id and status = 'awaiting_confirmation'
    and not exists (select 1 from public.order_lines where order_id = v_line.order_id and status <> 'removed');
end
$$;

-- Staff remove a line before it is started (no manager needed); afterwards it takes a void.
create or replace function public.staff_remove_line(p_staff_id uuid, p_line_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_line public.order_lines;
begin
  perform public.require_staff(p_staff_id, array['waiter', 'manager']::public.staff_role[]);
  select * into v_line from public.order_lines where id = p_line_id for update;
  if not found then raise exception 'line_not_found'; end if;
  if v_line.status <> 'sent' then raise exception 'line_already_started'; end if;
  update public.order_lines set status = 'removed' where id = p_line_id;
  perform public.refresh_order_completion(v_line.order_id);
  perform public.audit(p_staff_id, 'line.removed', 'order_lines', p_line_id);
end
$$;

-- ── Voids ──────────────────────────────────────────────────────────────────
create or replace function public.request_void(p_staff_id uuid, p_line_id uuid, p_reason text) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_line public.order_lines;
  v_void_id uuid;
  v_staff public.staff;
begin
  v_staff := public.require_staff(p_staff_id, array['waiter', 'manager']::public.staff_role[]);
  select * into v_line from public.order_lines where id = p_line_id for update;
  if not found or v_line.status in ('removed', 'voided') then
    raise exception 'line_not_voidable';
  end if;
  insert into public.voids (order_line_id, reason, requested_by_staff_id)
  values (p_line_id, trim(p_reason), p_staff_id)
  on conflict (order_line_id) do update
    set reason = excluded.reason, status = 'pending', requested_by_staff_id = excluded.requested_by_staff_id,
        requested_at = now(), decided_by_staff_id = null, decided_at = null, manager_note = null
    where public.voids.status = 'declined'
  returning id into v_void_id;
  if v_void_id is null then
    raise exception 'void_already_requested';
  end if;
  insert into public.alerts (type, order_id, message)
  values ('void_request', v_line.order_id,
          v_staff.name || ' asks to void ' || v_line.quantity || ' × ' || v_line.item_name || ': ' || trim(p_reason));
  perform public.audit(p_staff_id, 'void.requested', 'voids', v_void_id, jsonb_build_object('line', p_line_id, 'reason', p_reason));
  return v_void_id;
end
$$;

create or replace function public.decide_void(p_manager_id uuid, p_void_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql set search_path = '' as $$
declare
  v_void public.voids;
  v_line public.order_lines;
begin
  perform public.require_staff(p_manager_id, array['manager']::public.staff_role[]);
  select * into v_void from public.voids where id = p_void_id for update;
  if not found or v_void.status <> 'pending' then
    raise exception 'void_not_pending';
  end if;
  select * into v_line from public.order_lines where id = v_void.order_line_id for update;

  update public.voids
  set status = case when p_approve then 'approved' else 'declined' end::public.void_status,
      decided_by_staff_id = p_manager_id, decided_at = now(), manager_note = nullif(trim(p_note), '')
  where id = p_void_id;

  if p_approve then
    update public.order_lines set status = 'voided' where id = v_line.id;
    perform public.refresh_order_completion(v_line.order_id);
  else
    insert into public.alerts (type, order_id, target_staff_id, message)
    values ('void_request', v_line.order_id, v_void.requested_by_staff_id,
            'Void declined for ' || v_line.item_name || coalesce(': ' || nullif(trim(p_note), ''), ''));
  end if;

  update public.alerts set acknowledged_at = now(), acknowledged_by_staff_id = p_manager_id
  where order_id = v_line.order_id and type = 'void_request' and acknowledged_at is null
    and target_staff_id is null;
  perform public.audit(p_manager_id, case when p_approve then 'void.approved' else 'void.declined' end, 'voids', p_void_id,
                       jsonb_build_object('line', v_line.id, 'item', v_line.item_name, 'amount_kobo', v_line.unit_price_kobo * v_line.quantity, 'note', p_note));
end
$$;

-- ── Alerts from guests ─────────────────────────────────────────────────────
create or replace function public.guest_request_help(p_guest_id uuid, p_tab_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_table public.tables;
  v_name text;
begin
  if not exists (select 1 from public.tab_guests where tab_id = p_tab_id and guest_id = p_guest_id) then
    raise exception 'not_on_tab';
  end if;
  select t.* into v_table from public.tables t join public.tabs tb on tb.table_id = t.id where tb.id = p_tab_id;
  -- One open help alert per tab is enough.
  if exists (select 1 from public.alerts where tab_id = p_tab_id and type = 'help' and acknowledged_at is null) then
    return;
  end if;
  select name into v_name from public.guests where id = p_guest_id;
  insert into public.alerts (type, table_id, tab_id, target_staff_id, message)
  values ('help', v_table.id, p_tab_id, v_table.assigned_staff_id, 'Table ' || v_table.number || ': ' || v_name || ' asked for help');
end
$$;

-- Guest is ready to pay. Shared tab: one payer or an equal split. Private tab: the owner pays.
create or replace function public.guest_request_bill(p_guest_id uuid, p_tab_id uuid, p_split_count integer) returns bigint[]
language plpgsql set search_path = '' as $$
declare
  v_tab public.tabs;
  v_table public.tables;
  v_balance bigint;
  v_amounts bigint[];
  v_name text;
begin
  select * into v_tab from public.tabs where id = p_tab_id for update;
  if not found or v_tab.status <> 'open'
     or not exists (select 1 from public.tab_guests where tab_id = p_tab_id and guest_id = p_guest_id) then
    raise exception 'not_on_tab';
  end if;
  if v_tab.type = 'private' and p_split_count <> 1 then
    raise exception 'private_tab_no_split';
  end if;
  if exists (select 1 from public.orders where tab_id = p_tab_id and status = 'awaiting_confirmation') then
    raise exception 'order_awaiting_confirmation';
  end if;
  v_balance := public.tab_balance(p_tab_id);
  if v_balance <= 0 then
    raise exception 'nothing_to_pay';
  end if;
  v_amounts := public.split_amounts(v_balance, p_split_count);
  update public.tabs set split_count = p_split_count where id = p_tab_id;
  select * into v_table from public.tables where id = v_tab.table_id for update;
  update public.tables set status = 'bill_requested', bill_requested_at = now() where id = v_table.id;
  select name into v_name from public.guests where id = p_guest_id;

  update public.alerts set acknowledged_at = now()
  where tab_id = p_tab_id and type = 'bill_request' and acknowledged_at is null;
  insert into public.alerts (type, table_id, tab_id, target_staff_id, message)
  values ('bill_request', v_table.id, p_tab_id, v_table.assigned_staff_id,
          'Table ' || v_table.number || ' ready to pay (' ||
          case when v_tab.type = 'private' then v_name || '''s tab' else 'shared tab' end || '): ' ||
          case when p_split_count = 1 then public.naira(v_balance)
               else p_split_count || ' payers · ' ||
                    (select string_agg(public.naira(a), ', ') from unnest(v_amounts) a) end);
  return v_amounts;
end
$$;

create or replace function public.acknowledge_alert(p_staff_id uuid, p_alert_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform public.require_staff(p_staff_id, array['waiter', 'manager', 'bar']::public.staff_role[]);
  update public.alerts set acknowledged_at = now(), acknowledged_by_staff_id = p_staff_id
  where id = p_alert_id and acknowledged_at is null;
end
$$;

-- ── Payments ───────────────────────────────────────────────────────────────
-- Records the single Paystack payment for a kiosk order. The amount is the order total, never a client value.
create or replace function public.create_kiosk_payment(
  p_order_id uuid, p_service_charge_kobo integer, p_reference text, p_checkout_url text,
  p_transfer_bank text, p_transfer_account text, p_transfer_account_name text, p_expires_at timestamptz
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_order public.orders;
  v_id uuid;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.channel <> 'kiosk' or v_order.status <> 'awaiting_payment' then
    raise exception 'order_not_awaiting_payment';
  end if;
  insert into public.payments (order_id, payer_guest_id, amount_kobo, service_charge_kobo, channel, reference,
                               checkout_url, transfer_bank, transfer_account, transfer_account_name, expires_at)
  values (p_order_id, v_order.guest_id, public.order_total(p_order_id), p_service_charge_kobo, 'paystack', p_reference,
          p_checkout_url, p_transfer_bank, p_transfer_account, p_transfer_account_name, p_expires_at)
  returning id into v_id;
  return v_id;
end
$$;

-- Paystack confirmation (webhook, verify-by-reference recovery, or the dev simulator).
-- Each provider event is processed at most once; a repeated confirmation never double-releases an order.
-- A payment that lands after the guest walked away (order cancelled) still releases the order.
create or replace function public.confirm_paystack_payment(
  p_reference text, p_event_key text, p_event_type text, p_payload jsonb,
  p_amount_paid_kobo bigint, p_method public.payment_method
) returns text
language plpgsql set search_path = '' as $$
declare
  v_event_id uuid;
  v_payment public.payments;
begin
  insert into public.payment_events (provider_event_key, event_type, payload)
  values (p_event_key, p_event_type, coalesce(p_payload, '{}'::jsonb))
  on conflict (provider_event_key) do nothing
  returning id into v_event_id;
  if v_event_id is null then
    return 'duplicate';
  end if;

  select * into v_payment from public.payments where reference = p_reference and channel = 'paystack' for update;
  if not found then
    return 'unknown_reference';
  end if;
  update public.payment_events set payment_id = v_payment.id where id = v_event_id;

  if v_payment.status = 'paid' then
    return 'already_paid';
  end if;
  if p_amount_paid_kobo <> v_payment.amount_kobo + v_payment.service_charge_kobo then
    perform public.audit(null, 'payment.amount_mismatch', 'payments', v_payment.id,
                         jsonb_build_object('expected', v_payment.amount_kobo + v_payment.service_charge_kobo, 'paid', p_amount_paid_kobo));
    return 'amount_mismatch';
  end if;

  update public.payments set status = 'paid', paid_at = now(), method = coalesce(p_method, method) where id = v_payment.id;
  update public.orders set status = 'sent' where id = v_payment.order_id and status in ('awaiting_payment', 'cancelled');
  update public.alerts set acknowledged_at = now()
  where order_id = v_payment.order_id and type = 'unpaid_kiosk' and acknowledged_at is null;
  perform public.audit(null, 'payment.paid', 'payments', v_payment.id,
                       jsonb_build_object('reference', p_reference, 'source', p_event_type, 'channel', 'paystack'));
  return 'paid';
end
$$;

-- Paystack unavailable or the guest prefers it: the order goes to the bar marked Unpaid, with no service charge.
create or replace function public.kiosk_pay_at_bar(p_order_id uuid) returns text
language plpgsql set search_path = '' as $$
declare
  v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_order.channel <> 'kiosk' then
    raise exception 'order_not_found';
  end if;
  if exists (select 1 from public.payments where order_id = p_order_id and status = 'paid') then
    return 'already_paid';
  end if;
  if v_order.status not in ('awaiting_payment', 'cancelled') then
    return v_order.status::text;
  end if;
  update public.payments set status = 'cancelled' where order_id = p_order_id and status = 'awaiting';
  update public.orders set pay_at_bar = true, status = 'sent' where id = p_order_id;
  insert into public.alerts (type, order_id, message)
  values ('unpaid_kiosk', p_order_id, 'Kiosk #' || v_order.order_number || ' pays at the bar: ' || public.naira(public.order_total(p_order_id)));
  return 'pay_at_bar';
end
$$;

-- The guest walked away from the payment screen. A late payment still releases the order.
create or replace function public.kiosk_cancel_order(p_order_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  update public.orders set status = 'cancelled' where id = p_order_id and channel = 'kiosk' and status = 'awaiting_payment';
  update public.payments set status = 'cancelled' where order_id = p_order_id and status = 'awaiting';
end
$$;

-- Staff keyed the amount into the POS and it approved: record it with the POS reference.
-- Table bills: amount must not exceed the tab balance; settled tabs close and the table frees at zero.
-- Pay-at-the-bar kiosk orders: the full order amount.
create or replace function public.confirm_pos_payment(
  p_staff_id uuid, p_tab_id uuid, p_order_id uuid, p_amount_kobo bigint, p_reference text,
  p_method public.payment_method, p_payer_guest_id uuid default null
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_tab public.tabs;
  v_order public.orders;
  v_balance bigint;
  v_id uuid;
begin
  perform public.require_staff(p_staff_id, array['waiter', 'bar', 'manager']::public.staff_role[]);
  if coalesce(trim(p_reference), '') = '' then
    raise exception 'pos_reference_required';
  end if;
  if p_amount_kobo <= 0 then
    raise exception 'bad_amount';
  end if;

  if p_tab_id is not null then
    select * into v_tab from public.tabs where id = p_tab_id for update;
    if not found or v_tab.status <> 'open' then
      raise exception 'tab_not_open';
    end if;
    v_balance := public.tab_balance(p_tab_id);
    if p_amount_kobo > v_balance then
      raise exception 'amount_exceeds_balance';
    end if;
    insert into public.payments (tab_id, payer_guest_id, amount_kobo, channel, method, status, reference, confirmed_by_staff_id, paid_at)
    values (p_tab_id, p_payer_guest_id, p_amount_kobo, 'pos', p_method, 'paid', trim(p_reference), p_staff_id, now())
    returning id into v_id;
    if public.tab_balance(p_tab_id) = 0 then
      update public.alerts set acknowledged_at = now(), acknowledged_by_staff_id = p_staff_id
      where tab_id = p_tab_id and type = 'bill_request' and acknowledged_at is null;
    end if;
    perform public.settle_table(v_tab.table_id);
  else
    select * into v_order from public.orders where id = p_order_id for update;
    if not found or v_order.channel <> 'kiosk' or not v_order.pay_at_bar then
      raise exception 'order_not_pay_at_bar';
    end if;
    if exists (select 1 from public.payments where order_id = p_order_id and status = 'paid') then
      raise exception 'already_paid';
    end if;
    if p_amount_kobo <> public.order_total(p_order_id) then
      raise exception 'amount_must_equal_order_total';
    end if;
    insert into public.payments (order_id, payer_guest_id, amount_kobo, channel, method, status, reference, confirmed_by_staff_id, paid_at)
    values (p_order_id, v_order.guest_id, p_amount_kobo, 'pos', p_method, 'paid', trim(p_reference), p_staff_id, now())
    returning id into v_id;
    update public.alerts set acknowledged_at = now(), acknowledged_by_staff_id = p_staff_id
    where order_id = p_order_id and type = 'unpaid_kiosk' and acknowledged_at is null;
  end if;

  perform public.audit(p_staff_id, 'payment.paid', 'payments', v_id,
                       jsonb_build_object('channel', 'pos', 'amount_kobo', p_amount_kobo, 'reference', p_reference));
  return v_id;
end
$$;

-- ── Lock down: only the server (service role) may call these. ──────────────
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
