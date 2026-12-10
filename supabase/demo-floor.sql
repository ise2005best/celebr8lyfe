-- Demo floor: clears all live activity (orders, tabs, payments, alerts, scans) and stages realistic sample activity,
-- so the waiter, station and kiosk screens have something to show. Re-run it on the morning of the demo so timers look fresh.
-- Sample build only: it refuses to run once real menu content is loaded.
begin;

do $$
begin
  if exists (select 1 from public.menu_items where not is_sample) then
    raise exception 'Real menu content is loaded; demo-floor.sql is for the sample build only.';
  end if;
end $$;

delete from public.alerts;
delete from public.payment_events;
delete from public.payments;
delete from public.voids;
delete from public.orders;
delete from public.tab_guests;
delete from public.tabs;
delete from public.qr_scans;
delete from public.audit_log;
delete from public.order_counters where business_date = public.lagos_today();
update public.tables set status = 'free', opened_at = null, bill_requested_at = null where status <> 'free';

do $$
declare
  waiter uuid := '00000000-0000-4000-a000-000000000001';
  waiter2 uuid := '00000000-0000-4000-a000-000000000002';
  bar uuid := '00000000-0000-4000-a000-000000000003';
  kitchen uuid := '00000000-0000-4000-a000-000000000004';
  g_ada uuid := (select id from public.guests where phone = '+2348000000101');
  g_tunde uuid := (select id from public.guests where phone = '+2348000000102');
  g_zainab uuid := (select id from public.guests where phone = '+2348000000103');
  g_kelechi uuid := (select id from public.guests where phone = '+2348000000104');
  g_seyi uuid := (select id from public.guests where phone = '+2348000000105');
  g_ifeoma uuid := (select id from public.guests where phone = '+2348000000106');
  tab uuid;
  r jsonb;
  ids uuid[];
begin
  -- Table 3 (Tobi): shared tab, confirmed order in progress. Drinks being made, suya queued, a beer already served.
  tab := public.join_tab((select id from public.tables where number = 3), g_ada, 'shared');
  perform public.join_tab((select id from public.tables where number = 3), g_tunde, 'shared');
  r := public.place_order(jsonb_build_object('channel', 'table', 'tab_id', tab, 'guest_id', g_ada, 'lines', jsonb_build_array(
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Lagos Waters'), 'quantity', 2),
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Beef Suya'), 'quantity', 1, 'notes', 'Extra yaji, onions on the side'),
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Guinness Foreign Extra'), 'quantity', 1))));
  perform public.confirm_first_order(waiter, (r ->> 'order_id')::uuid, true);
  update public.orders set created_at = now() - interval '18 minutes', confirmed_at = now() - interval '17 minutes' where id = (r ->> 'order_id')::uuid;
  update public.order_lines set created_at = now() - interval '18 minutes' where order_id = (r ->> 'order_id')::uuid;
  perform public.set_line_status(bar, array(select id from public.order_lines where order_id = (r ->> 'order_id')::uuid and item_name = 'Lagos Waters'), 'preparing');
  perform public.set_line_status(waiter, array(select id from public.order_lines where order_id = (r ->> 'order_id')::uuid and item_name like 'Guinness%'), 'served');
  -- Tunde adds a drink of his own design a few minutes later (goes straight to the bar: the table is confirmed).
  r := public.place_order(jsonb_build_object('channel', 'table', 'tab_id', tab, 'guest_id', g_tunde, 'lines', jsonb_build_array(
    jsonb_build_object('quantity', 1, 'option_ids', jsonb_build_array(
      (select id from public.drink_options where name = 'Tequila'),
      (select id from public.drink_options where name = 'Mango'),
      (select id from public.drink_options where name = 'Chilli rim'))))));
  update public.orders set created_at = now() - interval '6 minutes' where id = (r ->> 'order_id')::uuid;
  update public.order_lines set created_at = now() - interval '6 minutes' where order_id = (r ->> 'order_id')::uuid;

  -- Table 5 (Tobi): first order waiting for the waiter to confirm.
  tab := public.join_tab((select id from public.tables where number = 5), g_kelechi, 'shared');
  r := public.place_order(jsonb_build_object('channel', 'table', 'tab_id', tab, 'guest_id', g_kelechi, 'lines', jsonb_build_array(
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Mango Margarita'), 'quantity', 1),
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Grilled Chicken Wings'), 'quantity', 1))));
  update public.orders set created_at = now() - interval '2 minutes' where id = (r ->> 'order_id')::uuid;
  update public.alerts set created_at = now() - interval '2 minutes' where order_id = (r ->> 'order_id')::uuid;

  -- Table 8 (Chioma): everything served, guests asked to split the bill two ways.
  tab := public.join_tab((select id from public.tables where number = 8), g_zainab, 'shared');
  perform public.join_tab((select id from public.tables where number = 8), g_seyi, 'shared');
  r := public.place_order(jsonb_build_object('channel', 'table', 'tab_id', tab, 'guest_id', g_zainab, 'lines', jsonb_build_array(
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Aged Old Fashioned'), 'quantity', 2),
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Small Chops Platter'), 'quantity', 1),
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Zobo Spritz'), 'quantity', 1))));
  perform public.confirm_first_order(waiter2, (r ->> 'order_id')::uuid, true);
  update public.orders set created_at = now() - interval '54 minutes', confirmed_at = now() - interval '53 minutes' where id = (r ->> 'order_id')::uuid;
  perform public.set_line_status(waiter2, array(select id from public.order_lines where order_id = (r ->> 'order_id')::uuid), 'served');
  perform public.guest_request_bill(g_seyi, tab, 2);
  update public.alerts set created_at = now() - interval '1 minute' where tab_id = tab and type = 'bill_request';

  -- Table 10 (Chioma, VIP): Ifeoma on a private tab, whisky ready to run, and she asked for help.
  tab := public.join_tab((select id from public.tables where number = 10), g_ifeoma, 'private');
  r := public.place_order(jsonb_build_object('channel', 'table', 'tab_id', tab, 'guest_id', g_ifeoma, 'lines', jsonb_build_array(
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Singleton 18'), 'quantity', 1, 'notes', 'Neat, water on the side'),
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Asun'), 'quantity', 1))));
  perform public.confirm_first_order(waiter2, (r ->> 'order_id')::uuid, true);
  update public.orders set created_at = now() - interval '11 minutes' where id = (r ->> 'order_id')::uuid;
  update public.order_lines set created_at = now() - interval '11 minutes' where order_id = (r ->> 'order_id')::uuid;
  perform public.set_line_status(kitchen, array(select id from public.order_lines where order_id = (r ->> 'order_id')::uuid and station = 'kitchen'), 'preparing');
  perform public.set_line_status(bar, array(select id from public.order_lines where order_id = (r ->> 'order_id')::uuid and station = 'bar'), 'ready');
  perform public.guest_request_help(g_ifeoma, tab);

  -- Kiosk: paid by scan, drinks ready for pickup at the bar.
  r := public.place_order(jsonb_build_object('channel', 'kiosk', 'guest_id', g_zainab, 'seat', 'bar', 'lines', jsonb_build_array(
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Guinness Martini'), 'quantity', 2))));
  perform public.create_kiosk_payment((r ->> 'order_id')::uuid, 58900, 'SAMPLE-' || (r ->> 'order_number'), null, null, null, null, null);
  perform public.confirm_paystack_payment('SAMPLE-' || (r ->> 'order_number'), 'sample-evt-' || (r ->> 'order_id'), 'sample', '{}',
                                          (r ->> 'total_kobo')::bigint + 58900, 'card');
  update public.orders set created_at = now() - interval '7 minutes' where id = (r ->> 'order_id')::uuid;
  update public.order_lines set created_at = now() - interval '7 minutes' where order_id = (r ->> 'order_id')::uuid;
  perform public.set_line_status(bar, array(select id from public.order_lines where order_id = (r ->> 'order_id')::uuid), 'ready');

  -- Kiosk: pay at the bar (Unpaid), two beers.
  r := public.place_order(jsonb_build_object('channel', 'kiosk', 'guest_id', g_tunde, 'seat', 'bar', 'pay_at_bar', true, 'lines', jsonb_build_array(
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Guinness Foreign Extra'), 'quantity', 2))));
  update public.orders set created_at = now() - interval '3 minutes' where id = (r ->> 'order_id')::uuid;
  update public.order_lines set created_at = now() - interval '3 minutes' where order_id = (r ->> 'order_id')::uuid;

  -- Kiosk: paid, food going to Table 2.
  r := public.place_order(jsonb_build_object('channel', 'kiosk', 'guest_id', g_seyi, 'seat', '2', 'lines', jsonb_build_array(
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Smoky Party Jollof & Chicken'), 'quantity', 1),
    jsonb_build_object('menu_item_id', (select id from public.menu_items where name = 'Fresh Pineapple Juice'), 'quantity', 1))));
  perform public.create_kiosk_payment((r ->> 'order_id')::uuid, 39100, 'SAMPLE-' || (r ->> 'order_number'), null, null, null, null, null);
  perform public.confirm_paystack_payment('SAMPLE-' || (r ->> 'order_number'), 'sample-evt-' || (r ->> 'order_id'), 'sample', '{}',
                                          (r ->> 'total_kobo')::bigint + 39100, 'transfer');
  update public.orders set created_at = now() - interval '4 minutes' where id = (r ->> 'order_id')::uuid;
  update public.order_lines set created_at = now() - interval '4 minutes' where order_id = (r ->> 'order_id')::uuid;
end $$;

-- Everything staged here is sample data.
update public.tabs set is_sample = true;
update public.orders set is_sample = true;
update public.payments set is_sample = true;
update public.alerts set is_sample = true;

commit;
