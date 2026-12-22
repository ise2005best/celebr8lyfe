-- M2 inventory, second part (I-02, I-04, B-05): orders take their recipes' ingredients off stock, and an item stock
-- can't cover is sold out.
--
-- 1. An order takes its ingredients when it reaches the bar or kitchen: at once when it goes straight there, or when
--    a first order is confirmed, a kiosk order is paid or sent to pay at the bar (orders.status becomes 'sent').
--    Create Your Drink lines take their choices' recipes. A count never goes below zero: an order takes what is left.
--    Each line's stock_movements ('order') record exactly what it took, so taking is done once per line, and an
--    approved void or a removed item puts back exactly that ('void').
-- 2. place_order refuses an order stock can't cover ('sold_out: <item>'), counting every line of the order together.
--    An order that has already been paid is never refused later: it takes what is left.
-- 3. broadcast_change: the menus are pinged only when an ingredient change turns an item sold out or brings it back.
-- An item without a recipe is never limited.

-- ── 1. What an order needs, takes and puts back ─────────────────────────────

-- One row per line and ingredient: the item's recipe, or its Create Your Drink choices' recipes, times the quantity.
create or replace function public.order_stock_needs(p_order_id uuid)
returns table (line_id uuid, item_name text, ingredient_id uuid, need numeric)
language sql stable set search_path = '' as $$
  select l.id, l.item_name, rl.ingredient_id, rl.quantity * l.quantity
  from public.order_lines l
  join public.recipe_lines rl on rl.menu_item_id = l.menu_item_id
  where l.order_id = p_order_id and l.status not in ('removed', 'voided')
  union all
  select l.id, l.item_name, rl.ingredient_id, rl.quantity * l.quantity
  from public.order_lines l
  join public.order_line_options o on o.order_line_id = l.id
  join public.recipe_lines rl on rl.drink_option_id = o.drink_option_id
  where l.order_id = p_order_id and l.status not in ('removed', 'voided')
$$;

-- I-04: raises 'sold_out: <item>' when the order needs more of an ingredient than there is.
create or replace function public.check_order_stock(p_order_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_short text;
begin
  -- Lock the ingredients in a fixed order, so two orders for the last one can't both pass.
  perform 1 from public.ingredients
  where id in (select ingredient_id from public.order_stock_needs(p_order_id))
  order by id for update;

  select n.item_name into v_short
  from public.order_stock_needs(p_order_id) n
  join (
    select ingredient_id, sum(need) as total from public.order_stock_needs(p_order_id) group by ingredient_id
  ) t on t.ingredient_id = n.ingredient_id
  join public.ingredients i on i.id = n.ingredient_id
  where t.total > i.stock
  order by n.item_name
  limit 1;
  if v_short is not null then
    raise exception 'sold_out: %', v_short;
  end if;
end
$$;

-- I-02: takes the ingredients of every line not yet taken, never below zero.
create or replace function public.take_order_stock(p_order_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  r record;
  v_take numeric;
begin
  for r in
    select n.line_id, n.ingredient_id, sum(n.need) as need
    from public.order_stock_needs(p_order_id) n
    where not exists (select 1 from public.stock_movements m where m.order_line_id = n.line_id and m.reason = 'order')
    group by n.line_id, n.ingredient_id
    order by n.ingredient_id, n.line_id
  loop
    select least(stock, r.need) into v_take from public.ingredients where id = r.ingredient_id for update;
    update public.ingredients set stock = stock - v_take where id = r.ingredient_id;
    -- Recorded even when nothing was left (0), so the line counts as taken.
    insert into public.stock_movements (ingredient_id, change, reason, order_line_id)
    values (r.ingredient_id, -v_take, 'order', r.line_id);
  end loop;
end
$$;

-- An approved void or a removed item puts back what its line took.
create or replace function public.put_back_line_stock(p_line_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  r record;
begin
  for r in
    select ingredient_id, -sum(change) as taken
    from public.stock_movements
    where order_line_id = p_line_id and reason in ('order', 'void')
    group by ingredient_id
    having -sum(change) > 0
    order by ingredient_id
  loop
    update public.ingredients set stock = stock + r.taken where id = r.ingredient_id;
    insert into public.stock_movements (ingredient_id, change, reason, order_line_id)
    values (r.ingredient_id, r.taken, 'void', p_line_id);
  end loop;
end
$$;

create or replace function public.order_stock_on_send() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'sent' and old.status is distinct from 'sent' then
    perform public.take_order_stock(new.id);
  end if;
  return null;
end
$$;

create or replace function public.line_stock_on_remove() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status in ('removed', 'voided') and old.status not in ('removed', 'voided') then
    perform public.put_back_line_stock(new.id);
  end if;
  return null;
end
$$;

drop trigger if exists order_stock on public.orders;
create trigger order_stock after update of status on public.orders
  for each row execute function public.order_stock_on_send();
drop trigger if exists line_stock on public.order_lines;
create trigger line_stock after update of status on public.order_lines
  for each row execute function public.line_stock_on_remove();

create index if not exists stock_movements_line on public.stock_movements (order_line_id) where order_line_id is not null;

revoke execute on function public.order_stock_needs(uuid) from public, anon, authenticated;
revoke execute on function public.check_order_stock(uuid) from public, anon, authenticated;
revoke execute on function public.take_order_stock(uuid) from public, anon, authenticated;
revoke execute on function public.put_back_line_stock(uuid) from public, anon, authenticated;
grant execute on function public.order_stock_needs(uuid) to service_role;
grant execute on function public.check_order_stock(uuid) to service_role;
grant execute on function public.take_order_stock(uuid) to service_role;
grant execute on function public.put_back_line_stock(uuid) to service_role;

-- ── 2. place_order checks and takes stock ───────────────────────────────────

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

  -- I-04: refuse an order that stock can't cover (sold out since the guest added it). I-02: an order that goes
  -- straight to the bar or kitchen takes its ingredients now; one that waits (first order, kiosk payment) takes them
  -- when it is sent (order_stock trigger below).
  perform public.check_order_stock(v_order_id);
  if v_status = 'sent' then
    perform public.take_order_stock(v_order_id);
  end if;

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

-- ── 3. Menu pings only when something turns sold out or comes back ──────────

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
