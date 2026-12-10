-- W-02a: a guest's later order at a table (one that goes straight to the bar and kitchen) alerts the table's
-- waiter, so they know what's coming. The first order already raises confirm_order; waiter orders raise nothing.
-- The alert stays until the waiter acknowledges it, or until the order is finished (the screen hides it then).

alter type public.alert_type add value if not exists 'new_order';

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
