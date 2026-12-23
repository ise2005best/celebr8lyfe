-- B-03 / W-03: when the bar or kitchen taps Start on a table's ticket, the table's waiter gets a "Being prepared"
-- alert naming what was started. It chimes once (no 30-second reminder), and clears itself once nothing of that
-- order and station is still preparing: the Ready alert takes over, or the waiter served it. The waiter can also
-- tap Got it. Kiosk orders raise none: no waiter is following them until they are ready.

alter type public.alert_type add value if not exists 'preparing';

create or replace function public.set_line_status(p_staff_id uuid, p_line_ids uuid[], p_status public.line_status)
returns integer
language plpgsql set search_path = '' as $$
declare
  v_staff public.staff;
  v_line record;
  v_count integer := 0;
  v_ready_groups jsonb := '{}'::jsonb;
  v_prep_groups jsonb := '{}'::jsonb;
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

    -- Start on a table's ticket tells its waiter.
    if p_status = 'preparing' and v_line.channel <> 'kiosk' then
      v_prep_groups := v_prep_groups || jsonb_build_object(v_line.order_id::text || ':' || v_line.station::text, true);
    end if;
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
    insert into public.alerts (type, table_id, order_id, tab_id, target_staff_id, station, message)
    values ('ready', v_table.id, v_order.id, v_order.tab_id, v_table.assigned_staff_id, split_part(v_key, ':', 2)::public.station,
            v_label || ' ' || case when split_part(v_key, ':', 2) = 'bar' then 'drinks' else 'food' end || ' ready');
  end loop;

  for v_key in select jsonb_object_keys(v_prep_groups) loop
    select * into v_order from public.orders where id = split_part(v_key, ':', 1)::uuid;
    select t.* into v_table from public.tables t join public.tabs tb on tb.table_id = t.id where tb.id = v_order.tab_id;
    if v_table.id is null or exists (
      select 1 from public.alerts a
      where a.type = 'preparing' and a.acknowledged_at is null and a.order_id = v_order.id
        and a.station = split_part(v_key, ':', 2)::public.station
    ) then
      continue;
    end if;
    insert into public.alerts (type, table_id, order_id, tab_id, target_staff_id, station, message)
    select 'preparing', v_table.id, v_order.id, v_order.tab_id, v_table.assigned_staff_id, split_part(v_key, ':', 2)::public.station,
           case when split_part(v_key, ':', 2) = 'bar' then 'Bar' else 'Kitchen' end || ' started ' ||
           string_agg(l.quantity || ' × ' || l.item_name, ', ' order by l.created_at)
    from public.order_lines l
    where l.order_id = v_order.id and l.station = split_part(v_key, ':', 2)::public.station and l.status = 'preparing';
  end loop;

  for v_line in select distinct order_id from public.order_lines where id = any (p_line_ids) loop
    perform public.refresh_order_completion(v_line.order_id);
  end loop;
  -- Served clears the ready alert once nothing of that order and station is still waiting to be carried out.
  -- Alerts from before this migration have no station: they clear once nothing in the order is ready.
  if p_status = 'served' then
    update public.alerts a set acknowledged_at = now(), acknowledged_by_staff_id = p_staff_id
    where a.type = 'ready' and a.acknowledged_at is null
      and a.order_id in (select order_id from public.order_lines where id = any (p_line_ids))
      and not exists (
        select 1 from public.order_lines l
        where l.order_id = a.order_id and l.status = 'ready' and (a.station is null or l.station = a.station)
      );
  end if;
  -- A "Being prepared" alert clears once nothing of its order and station is still preparing.
  update public.alerts a set acknowledged_at = now(), acknowledged_by_staff_id = p_staff_id
  where a.type = 'preparing' and a.acknowledged_at is null
    and a.order_id in (select order_id from public.order_lines where id = any (p_line_ids))
    and not exists (
      select 1 from public.order_lines l
      where l.order_id = a.order_id and l.status = 'preparing' and (a.station is null or l.station = a.station)
    );
  return v_count;
end
$$;
