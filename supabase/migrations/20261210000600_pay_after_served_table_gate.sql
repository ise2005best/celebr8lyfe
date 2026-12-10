-- Agreed 10 Dec:
-- 1. A table bill is paid only once everything on it has been served. Guests can't ask for the bill, and staff can't
--    record a POS payment on the tab, while any item is still sent, preparing or ready. This also stops a paid-up tab
--    closing with items still being made (they would vanish from the bar and kitchen screens).
-- 2. Until the waiter confirms a table's first order, nobody at the table can send another order or ask for the bill,
--    whichever tab they are on. Checked inside the transaction, with the table row locked, so two guests sending at
--    the same moment can't both get through.

-- Items on a tab that haven't reached the guest yet.
create or replace function public.tab_unserved_lines(p_tab_id uuid) returns integer
language sql stable set search_path = '' as $$
  select count(*)::integer
  from public.order_lines l join public.orders o on o.id = l.order_id
  where o.tab_id = p_tab_id and l.status in ('sent', 'preparing', 'ready')
$$;
revoke execute on function public.tab_unserved_lines(uuid) from public, anon, authenticated;
grant execute on function public.tab_unserved_lines(uuid) to service_role;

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
  -- Lock the table first: an order being sent at the same moment waits for this check, and this for it.
  perform 1 from public.tables where id = v_tab.table_id for update;
  if exists (
    select 1 from public.orders o join public.tabs t on t.id = o.tab_id
    where t.table_id = v_tab.table_id and t.status = 'open' and o.status = 'awaiting_confirmation'
  ) then
    raise exception 'order_awaiting_confirmation';
  end if;
  if public.tab_unserved_lines(p_tab_id) > 0 then
    raise exception 'items_not_served';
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
    if public.tab_unserved_lines(p_tab_id) > 0 then
      raise exception 'items_not_served';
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
      -- While the table's first order waits for the waiter, nobody at the table can send another, on any tab.
      if exists (
        select 1 from public.orders o join public.tabs t on t.id = o.tab_id
        where t.table_id = v_table.id and t.status = 'open' and o.status = 'awaiting_confirmation'
      ) then
        raise exception 'first_order_pending';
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
  if v_channel = 'table' and v_status = 'sent' then
    insert into public.alerts (type, table_id, order_id, tab_id, target_staff_id, message)
    select 'new_order', v_table.id, v_order_id, v_tab.id, v_table.assigned_staff_id,
           'Table ' || v_table.number || ': ' || coalesce((select name from public.guests where id = v_guest), 'A guest') ||
           ' added ' || string_agg(l.quantity || ' × ' || l.item_name, ', ' order by l.created_at, l.id)
    from public.order_lines l where l.order_id = v_order_id;
  end if;
  if v_channel = 'kiosk' and v_pay_at_bar then
    insert into public.alerts (type, order_id, message)
    values ('unpaid_kiosk', v_order_id, 'Kiosk #' || v_number || ' pays at the bar: ' || public.naira(v_total));
  end if;

  return jsonb_build_object('order_id', v_order_id, 'order_number', v_number, 'status', v_status, 'total_kobo', v_total);
end
$$;
