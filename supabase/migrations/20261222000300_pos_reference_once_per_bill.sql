-- W-08 (22 Dec): a POS reference can be used once per bill. When a split bill is paid as Bill 1, Bill 2…, each payment
-- needs its own POS receipt reference; typing one already on that bill is refused (duplicate_pos_reference). References
-- may still repeat across different bills, since terminals and days can give the same number. Otherwise
-- confirm_pos_payment is the same as in 20261210000600.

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
    -- Each payment on a bill has its own POS receipt: the same reference twice on one bill (Bill 1 and Bill 2 of a
    -- split) is refused. Spaces and letter case don't count. The tab row is locked above, so two taps can't race.
    if exists (
      select 1 from public.payments
      where tab_id = p_tab_id and channel = 'pos' and status = 'paid'
        and upper(regexp_replace(reference, '\s', '', 'g')) = upper(regexp_replace(p_reference, '\s', '', 'g'))
    ) then
      raise exception 'duplicate_pos_reference';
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
