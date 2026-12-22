-- End-to-end checks of the business rules in the Postgres functions.
-- Run against a scratch database that has the stubs, migrations and seed applied (scripts/db-check.sh).
-- Everything runs inside one transaction and is rolled back.
begin;

create or replace function pg_temp.expect(p_ok boolean, p_what text) returns void language plpgsql as $$
begin
  if not coalesce(p_ok, false) then raise exception 'FAILED: %', p_what; end if;
  raise notice 'ok  %', p_what;
end $$;

create or replace function pg_temp.expect_error(p_sql text, p_like text, p_what text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'FAILED (no error): %', p_what;
exception when others then
  if sqlerrm like 'FAILED%' then raise; end if;
  if sqlerrm not like p_like then raise exception 'FAILED (wrong error "%"): %', sqlerrm, p_what; end if;
  raise notice 'ok  %', p_what;
end $$;

do $$
declare
  waiter uuid := '00000000-0000-4000-a000-000000000001';
  bar uuid := '00000000-0000-4000-a000-000000000003';
  kitchen uuid := '00000000-0000-4000-a000-000000000004';
  manager uuid := '00000000-0000-4000-a000-000000000005';
  t1 uuid; t2 uuid; t2_tab uuid; r3 jsonb;
  ada uuid; tunde uuid; kiosk_guest uuid;
  shared_tab uuid; private_tab uuid;
  martini uuid; suya uuid; guinness uuid;
  vodka uuid; lime uuid; cream uuid; shot uuid; nospirit uuid;
  r jsonb; r2 jsonb; k jsonb;
  line_ids uuid[];
  pay_id uuid; v_void uuid;
  amounts bigint[];
  res text;
  bal bigint;
begin
  select id into t1 from tables where number = 1;
  select id into t2 from tables where number = 2;
  select id into martini from menu_items where name = 'Negroni';
  select id into suya from menu_items where name = 'Beef Suya';
  select id into guinness from menu_items where name = 'Chapman';
  select id into vodka from drink_options where name = 'Vodka';
  select id into lime from drink_options where name = 'Lime';
  select id into cream from drink_options where name = 'Cream';
  select id into shot from drink_options where name = 'Extra shot';
  select id into nospirit from drink_options where name = 'No spirit';

  -- Guests and identity
  ada := upsert_guest('+2348011110001', 'Ada');
  perform pg_temp.expect(upsert_guest('+2348011110001', 'Adaeze') = ada, 'returning phone keeps the same guest');
  perform pg_temp.expect((select name from guests where id = ada) = 'Adaeze', 'latest name replaces the old one');
  tunde := upsert_guest('+2348011110002', 'Tunde');
  perform pg_temp.expect(upsert_guest(null, 'Bisi') <> upsert_guest(null, 'Bisi'), 'guests without a phone number are each their own guest');
  kiosk_guest := upsert_guest(null, ' Chidi ');
  perform pg_temp.expect((select phone is null and name = 'Chidi' from guests where id = kiosk_guest), 'a guest can join with a name only');

  -- Tabs
  perform pg_temp.expect(record_qr_scan('nope', 'dev1') is null, 'unknown QR token is ignored');
  shared_tab := join_tab(t1, ada, 'shared', record_qr_scan('sample-table-01', 'dev1'));
  perform pg_temp.expect(join_tab(t1, tunde, 'shared') = shared_tab, 'second guest joins the same shared tab');
  perform pg_temp.expect((select status from tables where id = t1) = 'open', 'table opens on first tab');
  perform pg_temp.expect((select tab_id from qr_scans where device_id = 'dev1') = shared_tab, 'scan row records the tab');
  private_tab := join_tab(t1, tunde, 'private');
  perform pg_temp.expect(private_tab <> shared_tab, 'private tab is separate');

  -- First table order waits for the waiter, then later orders go straight through
  r := place_order(jsonb_build_object('channel', 'table', 'tab_id', shared_tab, 'guest_id', ada,
        'lines', jsonb_build_array(jsonb_build_object('menu_item_id', martini, 'quantity', 2),
                                   jsonb_build_object('menu_item_id', suya, 'quantity', 1, 'notes', 'extra yaji'))));
  perform pg_temp.expect(r ->> 'status' = 'awaiting_confirmation', 'first table order awaits confirmation');
  perform pg_temp.expect((r ->> 'total_kobo')::bigint = 2 * 2000000 + 1900000, 'order total uses menu prices');
  perform pg_temp.expect((select count(*) from alerts where order_id = (r ->> 'order_id')::uuid and type = 'confirm_order') = 1, 'waiter gets a confirm alert');
  perform pg_temp.expect((select count(distinct station) from order_lines where order_id = (r ->> 'order_id')::uuid) = 2, 'lines split by station');
  perform pg_temp.expect_error(format('select place_order(%L)', jsonb_build_object('channel','table','tab_id',shared_tab,'guest_id',upsert_guest('+2348011119999','Stranger'),'lines',jsonb_build_array(jsonb_build_object('menu_item_id',martini,'quantity',1)))),
                       '%guest_not_on_tab%', 'a guest not on the tab cannot order on it');
  -- Guest removal: only while the first order waits for the waiter (table 2, kept apart from the bill checks below)
  t2_tab := join_tab(t2, tunde, 'shared');
  r3 := place_order(jsonb_build_object('channel', 'table', 'tab_id', t2_tab, 'guest_id', tunde,
        'lines', jsonb_build_array(jsonb_build_object('menu_item_id', martini, 'quantity', 1),
                                   jsonb_build_object('menu_item_id', guinness, 'quantity', 1))));
  select array_agg(id order by id) into line_ids from order_lines where order_id = (r3 ->> 'order_id')::uuid;
  perform guest_remove_line(tunde, line_ids[1]);
  perform pg_temp.expect((select status from order_lines where id = line_ids[1]) = 'removed', 'guest can remove while the waiter has not confirmed');
  -- While it waits, nobody at the table can send another order, on the same tab or their own
  perform pg_temp.expect_error(format('select place_order(%L)', jsonb_build_object('channel','table','tab_id',t2_tab,'guest_id',tunde,'lines',jsonb_build_array(jsonb_build_object('menu_item_id', guinness, 'quantity', 1)))),
                       '%first_order_pending%', 'no second order on the tab while the first waits for the waiter');
  perform pg_temp.expect_error(format('select place_order(%L)', jsonb_build_object('channel','table','tab_id',join_tab(t2, ada, 'private'),'guest_id',ada,'lines',jsonb_build_array(jsonb_build_object('menu_item_id', guinness, 'quantity', 1)))),
                       '%first_order_pending%', 'no order on a private tab either while the table''s first order waits');
  perform confirm_first_order(waiter, (r3 ->> 'order_id')::uuid, true);
  perform pg_temp.expect_error(format('select guest_remove_line(%L, %L)', tunde, line_ids[2]), '%line_already_sent%', 'guest cannot remove once the order is sent');
  perform pg_temp.expect_error(format('select staff_remove_line(%L, %L)', waiter, line_ids[2]), '%line_needs_void%', 'staff cannot remove a sent item, even before the bar starts it');
  perform pg_temp.expect(request_void(waiter, line_ids[2], 'Guest changed mind') is not null, 'a sent item the bar has not started can be voided');
  perform pg_temp.expect((select status from order_lines where id = line_ids[2]) = 'sent', 'it stays on the bill until a manager approves');

  perform confirm_first_order(waiter, (r ->> 'order_id')::uuid, true);
  perform pg_temp.expect((select status from orders where id = (r ->> 'order_id')::uuid) = 'sent', 'confirmed order is sent');
  r2 := place_order(jsonb_build_object('channel', 'table', 'tab_id', private_tab, 'guest_id', tunde,
        'lines', jsonb_build_array(jsonb_build_object('menu_item_id', guinness, 'quantity', 3))));
  perform pg_temp.expect(r2 ->> 'status' = 'sent', 'later order at the table goes straight to stations');
  perform pg_temp.expect((select count(*) from alerts where order_id = (r2 ->> 'order_id')::uuid and type = 'new_order'
                          and message = 'Table 1: Tunde added 3 × Chapman' and acknowledged_at is null) = 1,
                         'a later order alerts the waiter with who added what');
  perform pg_temp.expect((select count(*) from alerts where order_id = (r ->> 'order_id')::uuid and type = 'new_order') = 0,
                         'a first order raises confirm_order, not new_order');

  -- Create Your Drink rules
  perform pg_temp.expect_error(format('select place_order(%L)', jsonb_build_object('channel','table','tab_id',shared_tab,'guest_id',ada,'lines',jsonb_build_array(jsonb_build_object('option_ids', jsonb_build_array(vodka, lime, cream))))),
                       '%blocked_combination%', 'blocked pair is rejected on the server');
  perform pg_temp.expect_error(format('select place_order(%L)', jsonb_build_object('channel','table','tab_id',shared_tab,'guest_id',ada,'lines',jsonb_build_array(jsonb_build_object('option_ids', jsonb_build_array(cream, lime))))),
                       '%', 'blocked pair checked both ways / base required');
  perform pg_temp.expect_error(format('select place_order(%L)', jsonb_build_object('channel','table','tab_id',shared_tab,'guest_id',ada,'lines',jsonb_build_array(jsonb_build_object('option_ids', jsonb_build_array(nospirit, shot))))),
                       '%blocked_combination%', 'no-spirit drink cannot take an extra shot');
  r := place_order(jsonb_build_object('channel', 'table', 'tab_id', shared_tab, 'guest_id', ada,
        'lines', jsonb_build_array(jsonb_build_object('option_ids', jsonb_build_array(vodka, lime, shot)))));
  perform pg_temp.expect((select unit_price_kobo from order_lines where order_id = (r ->> 'order_id')::uuid) = 300000 + 50000 + 150000, 'custom drink priced from its options');
  perform pg_temp.expect((select count(*) from order_line_options o join order_lines l on l.id = o.order_line_id where l.order_id = (r ->> 'order_id')::uuid) = 3, 'custom drink records each option');

  -- Lines the bar has started stay out of a guest's reach too
  select array_agg(id) into line_ids from order_lines where order_id = (r ->> 'order_id')::uuid;
  perform set_line_status(bar, line_ids, 'preparing');
  perform pg_temp.expect((select count(*) from alerts where order_id = (r ->> 'order_id')::uuid and type = 'preparing' and station = 'bar'
                          and acknowledged_at is null and message like 'Bar started 1 × %') = 1, 'Start tells the table''s waiter what the bar started');
  perform set_line_status(bar, line_ids, 'preparing');
  perform pg_temp.expect((select count(*) from alerts where order_id = (r ->> 'order_id')::uuid and type = 'preparing') = 1, 'a second Start raises no second alert');
  perform pg_temp.expect_error(format('select guest_remove_line(%L, %L)', ada, line_ids[1]), '%line_already_sent%', 'guest cannot remove after preparing');
  perform pg_temp.expect_error(format('select set_line_status(%L, %L, %L)', kitchen, line_ids, 'ready'), '%wrong_station%', 'kitchen cannot touch bar lines');

  -- Ready alerts the waiter; served completes
  perform pg_temp.expect(set_line_status(bar, line_ids, 'ready') = 1, 'bar marks ready');
  perform pg_temp.expect((select count(*) from alerts where order_id = (r ->> 'order_id')::uuid and type = 'ready' and message like 'Table 1 drinks ready') = 1, 'ready alert names table and station');
  perform pg_temp.expect((select count(*) from alerts where order_id = (r ->> 'order_id')::uuid and type = 'preparing' and acknowledged_at is null) = 0,
                         'Ready clears the being-prepared alert');
  perform set_line_status(waiter, line_ids, 'served');
  perform pg_temp.expect((select status from orders where id = (r ->> 'order_id')::uuid) = 'completed', 'order completes when every line is served');
  perform pg_temp.expect((select count(*) from alerts where order_id = (r ->> 'order_id')::uuid and type = 'ready' and acknowledged_at is null) = 0,
                         'serving the items clears their ready alert');
  -- Drinks and food in one order: serving the drinks clears only the drinks alert (table 2)
  r3 := place_order(jsonb_build_object('channel', 'table', 'tab_id', t2_tab, 'guest_id', tunde,
        'lines', jsonb_build_array(jsonb_build_object('menu_item_id', martini, 'quantity', 1),
                                   jsonb_build_object('menu_item_id', suya, 'quantity', 1))));
  perform set_line_status(bar, array(select id from order_lines where order_id = (r3 ->> 'order_id')::uuid and station = 'bar'), 'ready');
  perform set_line_status(kitchen, array(select id from order_lines where order_id = (r3 ->> 'order_id')::uuid and station = 'kitchen'), 'ready');
  perform set_line_status(waiter, array(select id from order_lines where order_id = (r3 ->> 'order_id')::uuid and station = 'bar'), 'served');
  perform pg_temp.expect((select count(*) from alerts where order_id = (r3 ->> 'order_id')::uuid and type = 'ready' and station = 'bar' and acknowledged_at is null) = 0,
                         'serving the drinks clears the drinks alert');
  perform pg_temp.expect((select count(*) from alerts where order_id = (r3 ->> 'order_id')::uuid and type = 'ready' and station = 'kitchen' and acknowledged_at is null) = 1,
                         'the food alert stays until the food is served');
  perform set_line_status(waiter, array(select id from order_lines where order_id = (r3 ->> 'order_id')::uuid and station = 'kitchen'), 'served');
  perform pg_temp.expect((select count(*) from alerts where order_id = (r3 ->> 'order_id')::uuid and type = 'ready' and acknowledged_at is null) = 0,
                         'serving the food clears the food alert');

  -- Voids need a manager
  select array[id] into line_ids from order_lines where item_name = 'Beef Suya' and order_id in (select id from orders where tab_id = shared_tab);
  v_void := request_void(waiter, line_ids[1], 'Guest changed mind');
  perform pg_temp.expect_error(format('select decide_void(%L, %L, true)', waiter, v_void), '%staff_not_allowed%', 'a waiter cannot approve a void');
  perform pg_temp.expect((select status from order_lines where id = line_ids[1]) <> 'voided', 'item stays on the bill until approved');
  perform decide_void(manager, v_void, true, 'ok');
  perform pg_temp.expect((select status from order_lines where id = line_ids[1]) = 'voided', 'approved void removes the item');
  perform pg_temp.expect((select count(*) from audit_log where action = 'void.approved') = 1, 'void approval is audited');

  -- Bill request, equal split with the remainder on the last payer, POS payments, table close
  perform pg_temp.expect(split_amounts(1000, 3) = array[334, 333, 333]::bigint[], 'split remainder goes to the first payer');
  bal := tab_balance(shared_tab);
  perform pg_temp.expect(percent_of(1600000, 1000) = 160000 and percent_of(1600000, 500) = 80000, 'service fee 10% and tax 5% of the subtotal');
  perform pg_temp.expect(percent_of(333, 500) = 17, 'charges round half up to the kobo');
  perform pg_temp.expect(
    (select total_kobo = subtotal_kobo + percent_of(subtotal_kobo, 1000) + percent_of(subtotal_kobo, 500) from tab_charges(shared_tab)),
    'table bill total is subtotal plus service fee plus consumption tax');
  perform pg_temp.expect(bal = (select total_kobo from tab_charges(shared_tab)) - tab_paid(shared_tab), 'balance includes the charges');
  perform pg_temp.expect(tab_subtotal(shared_tab) = 2 * 2000000 + 500000, 'subtotal excludes voided lines');
  perform pg_temp.expect(bal = 5175000, 'balance is 4,500,000 + 10% fee + 5% tax');
  -- Paying waits until everything on the tab has been served
  perform pg_temp.expect_error(format('select guest_request_bill(%L, %L, 3)', ada, shared_tab), '%items_not_served%', 'no bill request while items are still being made');
  perform pg_temp.expect_error(format('select confirm_pos_payment(%L, %L, null, %s, %L, %L)', waiter, shared_tab, 100, 'POS-0', 'card'), '%items_not_served%', 'no POS payment while items are still being made');
  perform set_line_status(waiter, array(select l.id from order_lines l join orders o on o.id = l.order_id
                                        where o.tab_id in (shared_tab, private_tab) and l.status in ('sent', 'preparing', 'ready')), 'served');
  amounts := guest_request_bill(ada, shared_tab, 3);
  perform pg_temp.expect(amounts[1] + amounts[2] + amounts[3] = bal, 'split amounts add up to the balance');
  perform pg_temp.expect((select status from tables where id = t1) = 'bill_requested', 'table shows bill requested');
  perform pg_temp.expect_error(format('select confirm_pos_payment(%L, %L, null, %s, %L, %L)', waiter, shared_tab, bal + 1, 'POS1', 'card'), '%amount_exceeds_balance%', 'cannot overpay a tab');
  perform pg_temp.expect_error(format('select confirm_pos_payment(%L, %L, null, %s, %L, %L)', waiter, shared_tab, amounts[1], '', 'card'), '%pos_reference_required%', 'POS reference is required');
  perform confirm_pos_payment(waiter, shared_tab, null, amounts[1], 'POS-1', 'card');
  perform confirm_pos_payment(waiter, shared_tab, null, amounts[2], 'POS-2', 'transfer');
  perform pg_temp.expect((select status from tabs where id = shared_tab) = 'open', 'tab stays open until zero');
  perform confirm_pos_payment(waiter, shared_tab, null, amounts[3], 'POS-3', 'card');
  perform pg_temp.expect((select status from tabs where id = shared_tab) = 'closed', 'tab closes at zero balance');
  perform pg_temp.expect((select status from tables where id = t1) = 'bill_requested', 'table stays busy while the private tab owes');
  perform confirm_pos_payment(waiter, private_tab, null, tab_balance(private_tab), 'POS-4', 'card');
  perform pg_temp.expect((select status from tables where id = t1) = 'free', 'table frees when every tab is at zero');

  -- Kiosk: paid first, then made
  kiosk_guest := upsert_guest('+2348011110003', 'Kemi');
  k := place_order(jsonb_build_object('channel', 'kiosk', 'guest_id', kiosk_guest, 'seat', 'bar',
        'lines', jsonb_build_array(jsonb_build_object('menu_item_id', martini, 'quantity', 1))));
  perform pg_temp.expect(k ->> 'status' = 'awaiting_payment', 'kiosk order waits for payment');
  pay_id := create_kiosk_payment((k ->> 'order_id')::uuid, 26500, 'C8-TEST-1', 'https://checkout.example/x', 'Wema', '0123456789', 'PAYSTACK-TITAN', now() + interval '30 min');
  perform pg_temp.expect((select amount_kobo from payments where id = pay_id) = 2000000, 'payment amount is the order total');
  perform pg_temp.expect(confirm_paystack_payment('C8-TEST-1', 'evt-1', 'charge.success', '{}', 2000000, 'card') = 'amount_mismatch', 'wrong amount does not release the order');
  perform pg_temp.expect(confirm_paystack_payment('C8-TEST-1', 'evt-2', 'charge.success', '{}', 2026500, 'transfer') = 'paid', 'correct amount marks paid');
  perform pg_temp.expect(confirm_paystack_payment('C8-TEST-1', 'evt-2', 'charge.success', '{}', 2026500, 'transfer') = 'duplicate', 'repeated webhook is processed once');
  perform pg_temp.expect(confirm_paystack_payment('C8-TEST-1', 'evt-3', 'verify', '{}', 2026500, 'card') = 'already_paid', 'second confirmation path is a no-op');
  perform pg_temp.expect((select status from orders where id = (k ->> 'order_id')::uuid) = 'sent', 'paid kiosk order reaches the stations');
  select array_agg(id) into line_ids from order_lines where order_id = (k ->> 'order_id')::uuid;
  perform set_line_status(bar, line_ids, 'preparing');
  perform set_line_status(bar, line_ids, 'ready');
  perform pg_temp.expect((select count(*) from alerts where order_id = (k ->> 'order_id')::uuid and type in ('ready', 'preparing')) = 0, 'kiosk bar pickup does not alert waiters');
  perform set_line_status(bar, line_ids, 'collected');
  perform pg_temp.expect((select status from orders where id = (k ->> 'order_id')::uuid) = 'completed', 'collected completes the kiosk order');

  -- Late payment after the guest walked away still releases the order
  k := place_order(jsonb_build_object('channel', 'kiosk', 'guest_id', kiosk_guest, 'seat', '7',
        'lines', jsonb_build_array(jsonb_build_object('menu_item_id', suya, 'quantity', 1))));
  perform create_kiosk_payment((k ->> 'order_id')::uuid, 24300, 'C8-TEST-2', null, null, null, null, null);
  perform kiosk_cancel_order((k ->> 'order_id')::uuid);
  perform pg_temp.expect(confirm_paystack_payment('C8-TEST-2', 'evt-4', 'charge.success', '{}', 1924300, 'card') = 'paid', 'late payment is accepted');
  perform pg_temp.expect((select status from orders where id = (k ->> 'order_id')::uuid) = 'sent', 'late payment releases the cancelled order');
  select array_agg(id) into line_ids from order_lines where order_id = (k ->> 'order_id')::uuid;
  perform set_line_status(kitchen, line_ids, 'ready');
  perform pg_temp.expect((select message from alerts where order_id = (k ->> 'order_id')::uuid and type = 'ready') = 'Kiosk #' || (k ->> 'order_number') || ', Table 7 food ready', 'kiosk table-seat ready alert');

  -- Pay at the bar fallback
  k := place_order(jsonb_build_object('channel', 'kiosk', 'guest_id', kiosk_guest, 'seat', 'bar',
        'lines', jsonb_build_array(jsonb_build_object('menu_item_id', guinness, 'quantity', 2))));
  perform create_kiosk_payment((k ->> 'order_id')::uuid, 0 + 6100, 'C8-TEST-3', null, null, null, null, null);
  perform pg_temp.expect(kiosk_pay_at_bar((k ->> 'order_id')::uuid) = 'pay_at_bar', 'switch to pay at the bar');
  perform pg_temp.expect((select status from orders where id = (k ->> 'order_id')::uuid) = 'sent', 'pay-at-bar order goes to the bar');
  perform pg_temp.expect((select status from payments where reference = 'C8-TEST-3') = 'cancelled', 'Paystack payment is closed');
  perform pg_temp.expect((select count(*) from alerts where order_id = (k ->> 'order_id')::uuid and type = 'unpaid_kiosk' and acknowledged_at is null) = 1, 'unpaid alert raised');
  perform pg_temp.expect_error(format('select confirm_pos_payment(%L, null, %L, %s, %L, %L)', bar, k ->> 'order_id', 1, 'POS-9', 'card'), '%amount_must_equal_order_total%', 'pay-at-bar must be the full amount');
  perform confirm_pos_payment(bar, null, (k ->> 'order_id')::uuid, 2000000, 'POS-9', 'card');
  perform pg_temp.expect((select service_charge_kobo from payments where reference = 'POS-9') = 0, 'pay-at-bar has no service charge');
  perform pg_temp.expect((select count(*) from alerts where order_id = (k ->> 'order_id')::uuid and type = 'unpaid_kiosk' and acknowledged_at is null) = 0, 'unpaid alert cleared once paid');

  -- Daily order numbers
  perform pg_temp.expect((select count(distinct order_number) = count(*) from orders where business_date = lagos_today()), 'order numbers are unique per day');

  -- Staff PINs
  perform pg_temp.expect(verify_staff_pin(manager, '9999'), 'correct PIN verifies');
  perform pg_temp.expect(not verify_staff_pin(manager, '1234'), 'wrong PIN fails');
end $$;

-- Web push: new alerts wait to be pushed once; push subscriptions are server-only.
select pg_temp.expect((select count(*) from alerts where pushed_at is null and acknowledged_at is null) > 0, 'new alerts wait to be pushed');
select pg_temp.expect((select relrowsecurity from pg_class where oid = 'public.push_subscriptions'::regclass), 'push subscriptions have RLS on');
select pg_temp.expect(not exists (select 1 from pg_policies where tablename = 'push_subscriptions'), 'no browser access to push subscriptions');

-- M2 stock (W-09, W-10, I-01, I-03): a delivery adds, a recount replaces, each change is logged with who made it.
do $$
declare
  waiter uuid := '00000000-0000-4000-a000-000000000001';
  bar uuid := '00000000-0000-4000-a000-000000000003';
  gin uuid;
  n numeric;
begin
  select id into gin from ingredients where name = 'Tanqueray gin';
  update ingredients set stock = 1000 where id = gin;
  n := staff_add_stock(waiter, gin, 700, 'delivery');
  perform pg_temp.expect(n = 1700 and (select stock from ingredients where id = gin) = 1700, 'a delivery adds to the count');
  n := staff_add_stock(waiter, gin, 1200, 'recount');
  perform pg_temp.expect(n = 1200, 'a recount replaces the count');
  perform pg_temp.expect((select array_agg(change order by created_at, change desc) from stock_movements where ingredient_id = gin) = array[700, -500]::numeric[]
    and (select bool_and(staff_id = waiter) from stock_movements where ingredient_id = gin), 'each stock change is logged with who made it');
  perform pg_temp.expect_error(format('select staff_add_stock(%L, %L, -5, %L)', waiter, gin, 'delivery'), '%invalid_input%', 'stock never goes below zero by hand');
  perform pg_temp.expect_error(format('select staff_add_stock(%L, %L, 0, %L)', waiter, gin, 'delivery'), '%invalid_input%', 'an empty delivery is refused');
  perform pg_temp.expect_error(format('select staff_add_stock(%L, %L, 5, %L)', bar, gin, 'delivery'), '%staff_not_allowed%', 'only waiters and managers add stock');
  perform staff_set_low_stock(waiter, gin, 1400);
  perform pg_temp.expect((select low_stock_at from ingredients where id = gin) = 1400, 'a waiter sets the low-stock level');
  perform staff_set_low_stock(waiter, gin, null);
  perform pg_temp.expect((select low_stock_at from ingredients where id = gin) is null, 'the low-stock level can be cleared');
  perform pg_temp.expect_error(format('insert into recipe_lines (ingredient_id, quantity) values (%L, 50)', gin), '%check%', 'a recipe line belongs to exactly one item or choice');
end $$;
select pg_temp.expect((select bool_and(relrowsecurity) from pg_class where oid in ('public.ingredients'::regclass, 'public.recipe_lines'::regclass, 'public.stock_movements'::regclass)), 'stock tables have RLS on');

-- Bookings on a busy night (migration 20261222000800): alerts survive the table freeing, a party waiting for an
-- occupied table isn't a no-show, no seating hours early, no booking in the past.
insert into staff (id, name, role, pin_hash) values
  ('00000000-0000-4000-a000-0000000000a1', 'Check Res', 'reservation_manager', 'x'),
  ('00000000-0000-4000-a000-0000000000a2', 'Check Waiter', 'waiter', 'x');
insert into tables (id, number) values
  ('00000000-0000-4000-b000-000000000001', 901), ('00000000-0000-4000-b000-000000000002', 902),
  ('00000000-0000-4000-b000-000000000003', 903), ('00000000-0000-4000-b000-000000000004', 904),
  ('00000000-0000-4000-b000-000000000005', 905);
do $$
declare
  rm uuid := '00000000-0000-4000-a000-0000000000a1';
  w uuid := '00000000-0000-4000-a000-0000000000a2';
  t1 uuid := '00000000-0000-4000-b000-000000000001';
  t2 uuid := '00000000-0000-4000-b000-000000000002';
  t3 uuid := '00000000-0000-4000-b000-000000000003';
  t4 uuid := '00000000-0000-4000-b000-000000000004';
  t5 uuid := '00000000-0000-4000-b000-000000000005';
  r uuid; r2 uuid; r4 uuid; tab uuid; settled boolean;
begin
  tab := staff_open_shared_tab(w, t1);
  r := book_reservation(rm, t1, 'Ada', null, 4, now() + interval '3 hours', null);
  insert into alerts (type, table_id, message) values ('help', t1, 'Table 901: help');
  perform close_table(w, t1);
  perform pg_temp.expect((select count(*) from alerts where reservation_id = r and acknowledged_at is null) = 1, 'closing a table keeps its booking alerts');
  perform pg_temp.expect((select count(*) from alerts where type = 'help' and table_id = t1 and acknowledged_at is null) = 0, 'closing a table clears the party''s alerts');

  tab := staff_open_shared_tab(w, t4);
  r := book_reservation(rm, t4, 'Femi', null, 2, now() + interval '4 hours', null);
  update tabs set status = 'closed', closed_at = now() where id = tab;
  settled := settle_table(t4);
  perform pg_temp.expect((select count(*) from alerts where reservation_id = r and acknowledged_at is null) = 1, 'a table freeing after payment keeps its booking alerts');

  insert into reservations (table_id, guest_name, party_size, starts_at) values (t2, 'Bola', 2, now() - interval '90 minutes') returning id into r2;
  tab := staff_open_shared_tab(w, t2);
  perform expire_reservations();
  perform pg_temp.expect((select status from reservations where id = r2) = 'booked', 'a booking is no no-show while its table is occupied');
  update tabs set status = 'closed', closed_at = now() - interval '10 minutes' where id = tab;
  update tables set status = 'free', opened_at = null where id = t2;
  perform expire_reservations();
  perform pg_temp.expect((select status from reservations where id = r2) = 'booked' and table_reserved_now(t2) = r2, 'the freed table stays held for the waiting party for an hour');
  perform pg_temp.expect_error(format('select join_tab(%L, null, %L)', t2, 'shared'), '%table_reserved%', 'walk-ins can''t take a table held for a waiting party');
  update tabs set closed_at = now() - interval '70 minutes' where id = tab;
  perform expire_reservations();
  perform pg_temp.expect((select status from reservations where id = r2) = 'no_show' and table_reserved_now(t2) is null, 'released an hour after the table freed');

  r := book_reservation(rm, t3, 'Chidi', null, 2, now() + interval '3 hours', null);
  perform pg_temp.expect_error(format('select seat_reservation(%L, %L)', w, r), '%reservation_too_early%', 'a booking can''t be seated before it holds its table');
  update reservations set starts_at = now() + interval '90 minutes' where id = r;
  perform seat_reservation(w, r);
  perform pg_temp.expect((select status from reservations where id = r) = 'seated', 'a booking is seated once it holds its table');

  perform pg_temp.expect_error(format('select book_reservation(%L, %L, %L, null, 2, %L, null)', rm, t4, 'Dayo', now() - interval '1 minute'), '%reservation_in_past%', 'a booking can''t be made for a time already past');
  insert into reservations (table_id, guest_name, party_size, starts_at) values (t4, 'Efe', 3, now() - interval '30 minutes') returning id into r4;
  perform edit_reservation(rm, r4, t5, 'Efe', null, 3, (select starts_at from reservations where id = r4), null);
  perform pg_temp.expect((select table_id from reservations where id = r4) = t5, 'a waiting party can be moved to another table at its own time');
  perform pg_temp.expect_error(format('select edit_reservation(%L, %L, %L, %L, null, 3, %L, null)', rm, r4, t5, 'Efe', now() - interval '5 minutes'), '%reservation_in_past%', 'a booking can''t be moved to a time already past');
end $$;

-- Realtime pings were sent to the right topics.
select pg_temp.expect((select count(*) from realtime.sent where topic = 'station:bar') > 0, 'bar station pinged');
select pg_temp.expect((select count(*) from realtime.sent where topic like 'tab:%') > 0, 'tab topics pinged');

rollback;
