-- Once an order has gone to the bar or kitchen, taking an item off needs a manager-approved void, even if the
-- station hasn't started it (agreed 10 Dec). Staff can still remove a line from a first order that the waiter
-- hasn't confirmed yet; after that, staff_remove_line refuses and the waiter requests a void instead.

create or replace function public.staff_remove_line(p_staff_id uuid, p_line_id uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_line record;
begin
  perform public.require_staff(p_staff_id, array['waiter', 'manager']::public.staff_role[]);
  select l.*, o.status as order_status into v_line
  from public.order_lines l join public.orders o on o.id = l.order_id
  where l.id = p_line_id for update of l;
  if not found then raise exception 'line_not_found'; end if;
  if v_line.order_status <> 'awaiting_confirmation' or v_line.status <> 'sent' then
    raise exception 'line_needs_void';
  end if;
  update public.order_lines set status = 'removed' where id = p_line_id;
  perform public.refresh_order_completion(v_line.order_id);
  update public.orders set status = 'cancelled'
  where id = v_line.order_id and status = 'awaiting_confirmation'
    and not exists (select 1 from public.order_lines where order_id = v_line.order_id and status <> 'removed');
  perform public.audit(p_staff_id, 'line.removed', 'order_lines', p_line_id);
end
$$;
