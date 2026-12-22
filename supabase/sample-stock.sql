-- Sample stock for the waiter tablet's Stock screen (M2, W-09/W-10) until the lounge sends its recipes and counts.
-- Every row is is_sample = true and is deleted before the 31 Dec launch. Run after supabase/menu.sql; re-running
-- replaces the sample ingredients (their movements go with them). Real ingredients (is_sample = false) are untouched.
-- Units: ml, g or piece. A bottle sold whole is its own ingredient, counted in pieces.
--
-- Sample recipes (I-02, I-04) for a few items, so orders count stock down and an item can sell out in a demo. They
-- avoid the items the browser tests order (Negroni, Jungle Bird, Paloma, Chapman, Beef Suya, Margarita, Old Fashioned,
-- Create Your Drink), so repeated test runs never empty them.

begin;

delete from public.recipe_lines where is_sample;
delete from public.ingredients where is_sample;

insert into public.ingredients (name, unit, stock, low_stock_at, is_sample) values
  ('Tanqueray gin',          'ml',    4200, 1400, true),
  ('Campari',                'ml',    1100, 1400, true),
  ('Sweet vermouth',         'ml',    2100,  700, true),
  ('Blanco tequila',         'ml',    2800, 1400, true),
  ('Bourbon',                'ml',     350,  700, true),
  ('Dark rum',               'ml',    2100,  700, true),
  ('Vodka',                  'ml',    3500, 1400, true),
  ('Triple sec',             'ml',     700,  350, true),
  ('Fresh lime juice',       'ml',    1500,  500, true),
  ('Pineapple juice',        'ml',    3000, 1000, true),
  ('Grapefruit soda',        'piece',   18,   12, true),
  ('Coca-Cola can',          'piece',   48,   24, true),
  ('Orange',                 'piece',   12,    6, true),
  ('Mint',                   'g',      150,   50, true),
  ('Sugar syrup',            'ml',     900,  300, true),
  ('Moët & Chandon Brut',    'piece',    0,    2, true),
  ('Beef (suya cut)',        'g',     4000, 1500, true);

insert into public.recipe_lines (menu_item_id, ingredient_id, quantity, is_sample)
select mi.id, i.id, v.quantity, true
from (values
  ('Tom Collins',                   'Tanqueray gin',     50),
  ('Tom Collins',                   'Fresh lime juice',  25),
  ('Tom Collins',                   'Sugar syrup',       15),
  ('Moscow Mule',                   'Vodka',             50),
  ('Moscow Mule',                   'Fresh lime juice',  15),
  ('Caipiroska',                    'Vodka',             50),
  ('Caipiroska',                    'Fresh lime juice',  25),
  ('Caipiroska',                    'Sugar syrup',       15),
  ('Whiskey Sour',                  'Bourbon',           60),
  ('Whiskey Sour',                  'Fresh lime juice',  25),
  ('Whiskey Sour',                  'Sugar syrup',       15),
  ('Blue Hawaiian',                 'Dark rum',          40),
  ('Blue Hawaiian',                 'Pineapple juice',   60),
  ('Soda or Energy Drink',          'Coca-Cola can',      1),
  ('Yagi Suya Mixed Grill Platter', 'Beef (suya cut)',  300)
) as v (item, ingredient, quantity)
join public.menu_items mi on mi.name = v.item
join public.ingredients i on i.name = v.ingredient and i.is_sample;

commit;
