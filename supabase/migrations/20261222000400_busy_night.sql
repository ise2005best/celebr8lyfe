-- Busy night (22 Dec, code review of M1): keeps the waiter tablet's alerts accurate all evening, keeps split shares the
-- same on every screen, and cuts unneeded reloads.
--
-- 1. Alerts that no longer need anyone are marked handled in the database, not only hidden on screen: a New order or
--    Being prepared alert once its order is finished, and every alert of a tab once it is paid and closed (and of the
--    table once it frees). Before this they piled up unhandled and could push real ones (Calling you, Bill requested)
--    out of the tray's newest-200 window late in the evening. Existing leftovers are tidied once below.
-- 2. tabs.split_payments_before: how many payments the tab had when the guests chose to split. The shares still to
--    pay are counted from the payments made after it (remainingShares in lib/money.ts), so a part payment before the
--    split, or a second split after Bill 1 paid, no longer makes the phone, the tablet and the alert disagree.
-- 3. broadcast_change: stock changes ping their own "stock" topic instead of "menu"; alerts also ping their table and
--    tab, and orders their table, so guest phones update at once without polling.
-- 4. Indexes for lookups that run on every tap or every few seconds.

-- ── 1. Alerts ───────────────────────────────────────────────────────────────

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
    -- A finished order's news alerts need nobody.
    update public.alerts set acknowledged_at = now()
    where order_id = p_order_id and type in ('new_order', 'preparing') and acknowledged_at is null;
  end if;
end
$$;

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
    -- The table is free: everything about it is done, as when a waiter closes it.
    update public.alerts set acknowledged_at = now() where table_id = p_table_id and acknowledged_at is null;
    return true;
  end if;
  return false;
end
$$;

-- Leftovers from before this migration.
update public.alerts a set acknowledged_at = now()
where a.acknowledged_at is null and a.type in ('new_order', 'preparing')
  and exists (select 1 from public.orders o where o.id = a.order_id and o.status <> 'sent');
update public.alerts a set acknowledged_at = now()
where a.acknowledged_at is null and a.type <> 'void_request'
  and exists (select 1 from public.tabs t where t.id = a.tab_id and t.status = 'closed');

-- ── 2. Split shares ─────────────────────────────────────────────────────────

alter table public.tabs add column if not exists split_payments_before integer not null default 0;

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
  -- Shares count only payments made from now on: earlier payments (a part payment, or Bill 1 of an earlier split)
  -- are already off the balance.
  update public.tabs
  set split_count = p_split_count,
      split_payments_before = (select count(*) from public.payments where tab_id = p_tab_id and status = 'paid')
  where id = p_tab_id;
  select * into v_table from public.tables where id = v_tab.table_id for update;
  update public.tables set status = 'bill_requested', bill_requested_at = now() where id = v_table.id;
  select name into v_name from public.guests where id = p_guest_id;

  update public.alerts set acknowledged_at = now()
  where tab_id = p_tab_id and type = 'bill_request' and acknowledged_at is null;
  insert into public.alerts (type, table_id, tab_id, target_staff_id, message)
  values ('bill_request', v_table.id, p_tab_id, v_table.assigned_staff_id,
          'Table ' || v_table.number || ' ready to pay (' ||
          case when v_tab.type = 'private' then v_name || '''s tab' else 'shared tab' end || '): ' ||
          'collect ' ||
          case when p_split_count = 1 then public.naira(v_balance)
               when v_amounts[1] = v_amounts[2] then public.naira(v_amounts[1]) || ' from each of ' || p_split_count || ' payers'
               else public.naira(v_amounts[1]) || ' from Bill 1, ' || public.naira(v_amounts[2]) || ' from ' ||
                    case when p_split_count = 2 then 'the other' else 'each of the other ' || (p_split_count - 1) end
          end);
  return v_amounts;
end
$$;

-- ── 3. Live pings ───────────────────────────────────────────────────────────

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
    when 'ingredients', 'recipe_lines' then
      -- Stock is the waiter tablet's alone: it no longer reloads every guest phone and the kiosk.
      v_topics := array['stock'];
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

-- ── 4. Indexes ──────────────────────────────────────────────────────────────

-- The kiosk payment screen reads the latest amount-mismatch log for its payment every 5 seconds.
create index if not exists audit_log_entity on public.audit_log (entity, entity_id, created_at desc);
-- Every Start, Ready and Served tap clears alerts by order; calls and bills are looked up by table and tab.
create index if not exists alerts_order on public.alerts (order_id) where order_id is not null;
create index if not exists alerts_tab_open on public.alerts (tab_id) where acknowledged_at is null;
create index if not exists alerts_table_open on public.alerts (table_id, type) where acknowledged_at is null;
create index if not exists payments_order on public.payments (order_id) where order_id is not null;
