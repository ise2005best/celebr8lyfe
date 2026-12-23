-- Row-level security and live updates.
--
-- Access model (M1):
--   • RLS is on for every table with no policies, so the public (publishable/anon) key can read or write nothing.
--   • All reads and writes run on the server with the secret key, after the server action checks who is acting
--     (staff PIN session or guest session) and validates input.
--   • Live updates use Supabase Realtime Broadcast: triggers send a small "changed" ping (no row data) to topics
--     such as floor, station:bar, tab:<id> and order:<id>. Screens refetch from the server when pinged,
--     so local state is never trusted over the server.

-- ── RLS on every table ─────────────────────────────────────────────────────
alter table public.staff enable row level security;
alter table public.tables enable row level security;
alter table public.guests enable row level security;
alter table public.tabs enable row level security;
alter table public.tab_guests enable row level security;
alter table public.qr_scans enable row level security;
alter table public.menu_sections enable row level security;
alter table public.menu_items enable row level security;
alter table public.drink_options enable row level security;
alter table public.drink_option_rules enable row level security;
alter table public.featured_drinks enable row level security;
alter table public.order_counters enable row level security;
alter table public.orders enable row level security;
alter table public.order_lines enable row level security;
alter table public.order_line_options enable row level security;
alter table public.voids enable row level security;
alter table public.payments enable row level security;
alter table public.payment_events enable row level security;
alter table public.alerts enable row level security;
alter table public.audit_log enable row level security;
alter table public.members enable row level security;

-- ── Broadcast pings ────────────────────────────────────────────────────────
create or replace function public.broadcast_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_topics text[] := '{}';
  v_tab text;
  v_topic text;
begin
  case tg_table_name
    when 'orders' then
      v_topics := array['floor', 'station:bar', 'station:kitchen', 'order:' || (v_row ->> 'id')];
      if v_row ->> 'tab_id' is not null then v_topics := v_topics || ('tab:' || (v_row ->> 'tab_id')); end if;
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
    when 'alerts', 'voids' then
      v_topics := array['floor'];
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

create trigger broadcast_orders after insert or update or delete on public.orders
  for each row execute function public.broadcast_change();
create trigger broadcast_order_lines after insert or update or delete on public.order_lines
  for each row execute function public.broadcast_change();
create trigger broadcast_payments after insert or update or delete on public.payments
  for each row execute function public.broadcast_change();
create trigger broadcast_tabs after insert or update or delete on public.tabs
  for each row execute function public.broadcast_change();
create trigger broadcast_tab_guests after insert or update or delete on public.tab_guests
  for each row execute function public.broadcast_change();
create trigger broadcast_tables after insert or update or delete on public.tables
  for each row execute function public.broadcast_change();
create trigger broadcast_alerts after insert or update or delete on public.alerts
  for each row execute function public.broadcast_change();
create trigger broadcast_voids after insert or update or delete on public.voids
  for each row execute function public.broadcast_change();
create trigger broadcast_menu_sections after insert or update or delete on public.menu_sections
  for each row execute function public.broadcast_change();
create trigger broadcast_menu_items after insert or update or delete on public.menu_items
  for each row execute function public.broadcast_change();
create trigger broadcast_drink_options after insert or update or delete on public.drink_options
  for each row execute function public.broadcast_change();
create trigger broadcast_drink_option_rules after insert or update or delete on public.drink_option_rules
  for each row execute function public.broadcast_change();
create trigger broadcast_featured_drinks after insert or update or delete on public.featured_drinks
  for each row execute function public.broadcast_change();

revoke execute on function public.broadcast_change() from public, anon, authenticated;
