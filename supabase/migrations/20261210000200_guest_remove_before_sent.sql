-- Guests remove their own items only while the table's first order is waiting for the waiter (agreed 10 Dec).
-- Once an order has gone to the bar or kitchen, only staff can take an item off (void, or staff removal).

create or replace function public.guest_remove_line(p_guest_id uuid, p_line_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_line record;
begin
  select l.*, o.tab_id, o.status as order_status into v_line
  from public.order_lines l join public.orders o on o.id = l.order_id
  where l.id = p_line_id for update of l;
  if not found or v_line.placed_by_guest_id is distinct from p_guest_id
     or not exists (select 1 from public.tab_guests where tab_id = v_line.tab_id and guest_id = p_guest_id) then
    raise exception 'line_not_yours';
  end if;
  if v_line.order_status <> 'awaiting_confirmation' or v_line.status <> 'sent' then
    raise exception 'line_already_sent';
  end if;
  update public.order_lines set status = 'removed' where id = p_line_id;
  perform public.refresh_order_completion(v_line.order_id);
  update public.orders set status = 'cancelled'
  where id = v_line.order_id and status = 'awaiting_confirmation'
    and not exists (select 1 from public.order_lines where order_id = v_line.order_id and status <> 'removed');
end
$$;
