-- T-06 (22 Dec): a guest can call the waiter from the table's QR page before joining a tab. The help alert belongs to
-- the table; it names the guest and their tab when they have joined one, and otherwise says "a guest". One call waits
-- per table: tapping again while one is unanswered adds nothing. guest_request_help (per tab) stays for older builds.
create or replace function public.guest_call_waiter(p_table_id uuid, p_guest_id uuid default null) returns void
language plpgsql set search_path = '' as $$
declare
  v_table public.tables;
  v_tab_id uuid;
  v_name text;
begin
  -- Lock the table row so two taps at once still make one alert.
  select * into v_table from public.tables where id = p_table_id for update;
  if not found then
    raise exception 'table_not_found';
  end if;

  if exists (select 1 from public.alerts where table_id = p_table_id and type = 'help' and acknowledged_at is null) then
    return;
  end if;

  -- A guest who has joined an open tab at this table is named, and the alert is linked to their tab.
  if p_guest_id is not null then
    select tb.id, g.name into v_tab_id, v_name
    from public.tab_guests tg
    join public.tabs tb on tb.id = tg.tab_id
    join public.guests g on g.id = tg.guest_id
    where tg.guest_id = p_guest_id and tb.table_id = p_table_id and tb.status = 'open'
    order by tg.joined_at desc
    limit 1;
  end if;

  insert into public.alerts (type, table_id, tab_id, target_staff_id, message)
  values ('help', v_table.id, v_tab_id, v_table.assigned_staff_id, 'Table ' || v_table.number || ': ' || coalesce(v_name, 'a guest') || ' asked for help');
end
$$;

revoke execute on function public.guest_call_waiter(uuid, uuid) from public, anon, authenticated;
grant execute on function public.guest_call_waiter(uuid, uuid) to service_role;
