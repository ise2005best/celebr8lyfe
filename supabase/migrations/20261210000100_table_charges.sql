-- Table bills add a service fee and Lagos consumption tax (agreed 10 Dec 2026).
--   subtotal         = the tab's items
--   service fee      = 10% of the subtotal
--   consumption tax  = 5% of the subtotal
--   total            = subtotal + service fee + consumption tax
-- Kiosk orders are not affected: they keep only their Paystack fee charge.
-- The rates are stored on each tab when it opens, so changing them later (M2 dashboard) never changes an open or past bill.

alter table public.tabs
  add column service_fee_bps integer not null default 1000 check (service_fee_bps between 0 and 3000),
  add column consumption_tax_bps integer not null default 500 check (consumption_tax_bps between 0 and 2000);

comment on column public.tabs.service_fee_bps is 'Service fee in basis points of the subtotal (1000 = 10%), copied when the tab opens';
comment on column public.tabs.consumption_tax_bps is 'Consumption tax in basis points of the subtotal (500 = 5%), copied when the tab opens';

-- A percentage of an amount in kobo, rounded half up to the nearest kobo.
create or replace function public.percent_of(p_kobo bigint, p_bps integer) returns bigint
language sql immutable set search_path = '' as $$
  select (p_kobo * p_bps + 5000) / 10000
$$;

-- The tab's items before charges (what tab_total used to return).
create or replace function public.tab_subtotal(p_tab_id uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce(sum(l.unit_price_kobo::bigint * l.quantity), 0)
  from public.order_lines l
  join public.orders o on o.id = l.order_id
  where o.tab_id = p_tab_id
    and o.status not in ('rejected', 'cancelled')
    and l.status not in ('removed', 'voided')
$$;

create or replace function public.tab_charges(p_tab_id uuid)
returns table (subtotal_kobo bigint, service_fee_kobo bigint, consumption_tax_kobo bigint, total_kobo bigint)
language sql stable set search_path = '' as $$
  select s.subtotal, s.fee, s.tax, s.subtotal + s.fee + s.tax
  from (
    select x.subtotal,
           public.percent_of(x.subtotal, t.service_fee_bps) as fee,
           public.percent_of(x.subtotal, t.consumption_tax_bps) as tax
    from public.tabs t
    cross join lateral (select public.tab_subtotal(t.id) as subtotal) x
    where t.id = p_tab_id
  ) s
$$;

-- The amount the table owes: items plus service fee and tax. tab_balance, the bill split, the POS payment cap and
-- closing a table all build on this, so they include the charges from now on.
create or replace function public.tab_total(p_tab_id uuid) returns bigint
language sql stable set search_path = '' as $$
  select coalesce((select total_kobo from public.tab_charges(p_tab_id)), 0)
$$;

revoke execute on function public.percent_of(bigint, integer) from public, anon, authenticated;
revoke execute on function public.tab_subtotal(uuid) from public, anon, authenticated;
revoke execute on function public.tab_charges(uuid) from public, anon, authenticated;
grant execute on function public.percent_of(bigint, integer) to service_role;
grant execute on function public.tab_subtotal(uuid) to service_role;
grant execute on function public.tab_charges(uuid) to service_role;
