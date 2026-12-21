-- M2 inventory, first part (W-09, W-10, I-01, I-03): stock is counted by ingredient. Waiters add stock (a delivery
-- adds to the count, a recount replaces it) and set each ingredient's own low-stock level on the waiter tablet.
-- Each change is a stock_movements row naming who made it.
--
-- Recipes (recipe_lines) are stored here too, so our team can enter them as the lounge sends them. Taking an order's
-- ingredients off stock (I-02), sold out on the menus (I-04) and the bar and kitchen low-stock alerts (B-05) come in
-- the next migration; until then nothing here changes ordering.

create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  unit text not null check (unit in ('ml', 'g', 'piece')),
  stock numeric not null default 0 check (stock >= 0),
  low_stock_at numeric check (low_stock_at is null or low_stock_at >= 0),
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index ingredients_name on public.ingredients (lower(name));

create table public.recipe_lines (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid references public.menu_items (id) on delete cascade,
  drink_option_id uuid references public.drink_options (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  quantity numeric not null check (quantity > 0),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  check (num_nonnulls(menu_item_id, drink_option_id) = 1)
);
create unique index recipe_lines_item on public.recipe_lines (menu_item_id, ingredient_id) where menu_item_id is not null;
create unique index recipe_lines_option on public.recipe_lines (drink_option_id, ingredient_id) where drink_option_id is not null;

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  change numeric not null,
  reason text not null check (reason in ('delivery', 'recount', 'order', 'void')),
  order_line_id uuid references public.order_lines (id) on delete set null,
  staff_id uuid references public.staff (id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index stock_movements_ingredient on public.stock_movements (ingredient_id, created_at desc);

-- RLS on, no policies: only the server (secret key) reads and writes, after checking who is acting.
alter table public.ingredients enable row level security;
alter table public.recipe_lines enable row level security;
alter table public.stock_movements enable row level security;

-- Stock changes ping the "menu" topic (broadcast_change's default), which the waiter tablet and the menus listen to.
create trigger broadcast_ingredients after insert or update or delete on public.ingredients
  for each row execute function public.broadcast_change();
create trigger broadcast_recipe_lines after insert or update or delete on public.recipe_lines
  for each row execute function public.broadcast_change();

-- I-01: a delivery adds p_amount; a recount sets the count to p_amount. Returns the new count.
create or replace function public.staff_add_stock(p_staff_id uuid, p_ingredient_id uuid, p_amount numeric, p_reason text)
returns numeric
language plpgsql set search_path = '' as $$
declare
  v_ing public.ingredients;
  v_new numeric;
begin
  perform public.require_staff(p_staff_id, array['waiter', 'manager']::public.staff_role[]);
  if p_reason not in ('delivery', 'recount') then raise exception 'invalid_input'; end if;
  if p_amount is null or p_amount < 0 or (p_reason = 'delivery' and p_amount = 0) then raise exception 'invalid_input'; end if;
  select * into v_ing from public.ingredients where id = p_ingredient_id for update;
  if not found then raise exception 'ingredient_not_found'; end if;

  v_new := case when p_reason = 'delivery' then v_ing.stock + p_amount else p_amount end;
  update public.ingredients set stock = v_new where id = p_ingredient_id;
  insert into public.stock_movements (ingredient_id, change, reason, staff_id)
  values (p_ingredient_id, v_new - v_ing.stock, p_reason, p_staff_id);
  perform public.audit(p_staff_id, 'stock.' || p_reason, 'ingredients', p_ingredient_id,
    jsonb_build_object('from', v_ing.stock, 'to', v_new));
  return v_new;
end
$$;

-- I-03: the level that marks an ingredient low (null: no level).
create or replace function public.staff_set_low_stock(p_staff_id uuid, p_ingredient_id uuid, p_level numeric)
returns void
language plpgsql set search_path = '' as $$
declare
  v_old numeric;
begin
  perform public.require_staff(p_staff_id, array['waiter', 'manager']::public.staff_role[]);
  if p_level is not null and p_level < 0 then raise exception 'invalid_input'; end if;
  select low_stock_at into v_old from public.ingredients where id = p_ingredient_id for update;
  if not found then raise exception 'ingredient_not_found'; end if;
  update public.ingredients set low_stock_at = p_level where id = p_ingredient_id;
  perform public.audit(p_staff_id, 'stock.low_level', 'ingredients', p_ingredient_id,
    jsonb_build_object('from', v_old, 'to', p_level));
end
$$;

revoke execute on function public.staff_add_stock(uuid, uuid, numeric, text) from public, anon, authenticated;
revoke execute on function public.staff_set_low_stock(uuid, uuid, numeric) from public, anon, authenticated;
