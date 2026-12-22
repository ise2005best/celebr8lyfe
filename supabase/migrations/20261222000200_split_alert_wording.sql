-- W-08 (22 Dec): the waiter's "ready to pay" alert says what to collect instead of listing every share:
-- "Table 5 ready to pay (shared tab): collect ₦11,500 from each of 3 payers". When Bill 1 carries the leftover kobo:
-- "collect ₦11,500.02 from Bill 1, ₦11,500 from each of the other 2". One payer: "collect ₦34,500". Matches
-- describeSplit in lib/money.ts. Otherwise guest_request_bill is the same as in 20261210000600.
--
-- Also fixes public.naira(): it rounded the naira before adding the kobo, so ₦11,500.50 read "₦11,501.50".

create or replace function public.naira(p_kobo bigint) returns text
language sql immutable set search_path = '' as $$
  select '₦' || to_char(p_kobo / 100, 'FM999,999,999,990') ||
         case when p_kobo % 100 <> 0 then '.' || lpad((abs(p_kobo) % 100)::text, 2, '0') else '' end
$$;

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
          'collect ' ||
          case when p_split_count = 1 then public.naira(v_balance)
               when v_amounts[1] = v_amounts[2] then public.naira(v_amounts[1]) || ' from each of ' || p_split_count || ' payers'
               else public.naira(v_amounts[1]) || ' from Bill 1, ' || public.naira(v_amounts[2]) || ' from ' ||
                    case when p_split_count = 2 then 'the other' else 'each of the other ' || (p_split_count - 1) end
          end);
  return v_amounts;
end
$$;
