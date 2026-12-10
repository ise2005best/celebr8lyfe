-- Sample content for the M1 build and the 14 Dec stakeholder demo.
-- Every row is is_sample = true and is deleted before the 31 Dec launch (see supabase/delete-sample-rows.sql).
-- Prices, copy and people are dummy. Some drinks use photos from the lounge's own site; the rest show placeholders.
-- Run once on an empty database, after the migrations. Then run supabase/demo-floor.sql for live demo activity.
--
-- Staff PINs (sample only):  Tobi 1111 · Chioma 2222 (waiters) · Femi 3333 (bar) · Bisi 4444 (kitchen) · Kemi 9999 (manager)

begin;

-- ── Staff ──────────────────────────────────────────────────────────────────
insert into public.staff (id, name, role, pin_hash, is_sample) values
  ('00000000-0000-4000-a000-000000000001', 'Tobi',   'waiter',  extensions.crypt('1111', extensions.gen_salt('bf')), true),
  ('00000000-0000-4000-a000-000000000002', 'Chioma', 'waiter',  extensions.crypt('2222', extensions.gen_salt('bf')), true),
  ('00000000-0000-4000-a000-000000000003', 'Femi',   'bar',     extensions.crypt('3333', extensions.gen_salt('bf')), true),
  ('00000000-0000-4000-a000-000000000004', 'Bisi',   'kitchen', extensions.crypt('4444', extensions.gen_salt('bf')), true),
  ('00000000-0000-4000-a000-000000000005', 'Kemi',   'manager', extensions.crypt('9999', extensions.gen_salt('bf')), true);

-- ── Tables (fixed sample QR tokens so demo links stay stable) ──────────────
insert into public.tables (number, section, qr_token, assigned_staff_id, is_sample)
select n,
       case when n <= 6 then 'Lounge' when n <= 9 then 'Rooftop' else 'VIP' end,
       'sample-table-' || lpad(n::text, 2, '0'),
       case when n <= 6 then '00000000-0000-4000-a000-000000000001'::uuid else '00000000-0000-4000-a000-000000000002'::uuid end,
       true
from generate_series(1, 12) n;

-- ── Menu ───────────────────────────────────────────────────────────────────
insert into public.menu_sections (id, name, default_station, sort_order, is_sample) values
  ('00000000-0000-4000-b000-000000000001', 'Signature Cocktails', 'bar',     1, true),
  ('00000000-0000-4000-b000-000000000002', 'Classic Cocktails',   'bar',     2, true),
  ('00000000-0000-4000-b000-000000000003', 'Mocktails',           'bar',     3, true),
  ('00000000-0000-4000-b000-000000000004', 'Fresh Juices',        'bar',     4, true),
  ('00000000-0000-4000-b000-000000000005', 'Straight Servings',   'bar',     5, true),
  ('00000000-0000-4000-b000-000000000006', 'Beer & Stout',        'bar',     6, true),
  ('00000000-0000-4000-b000-000000000007', 'Small Chops',         'kitchen', 7, true),
  ('00000000-0000-4000-b000-000000000008', 'Grills',              'kitchen', 8, true),
  ('00000000-0000-4000-b000-000000000009', 'Mains',               'kitchen', 9, true);

-- photo: a full URL for the demo photos from the lounge's site, null for a placeholder.
insert into public.menu_items (section_id, name, description, ingredients, story, price_kobo, photo_public_id, best_seller_rank, is_staff_pick, sort_order, is_sample)
select s.id, i.name, i.description, i.ingredients, i.story, i.naira * 100,
       case when i.photo is null then null else 'https://www.celebr8lyfe.click/image/' || i.photo end,
       i.rank, i.pick, i.sort, true
from (values
  -- Signature Cocktails
  ('Signature Cocktails', 'Guinness Martini', 'Stout and Black Label shaken hard over cold brew, with a creamy head.',
   'Guinness stout, Johnnie Walker Black Label, cold brew coffee, simple syrup',
   'Our take on a Lagos night: something dark, something smooth, and a little kick to keep you up.', 16000, 'martiniguiness.jpeg', 1, true, 1),
  ('Signature Cocktails', 'Lagos Waters', 'Clean, bright and dangerously easy. Cucumber and lime over crushed ice.',
   'Gin, cucumber, lime, elderflower, soda', 'Named for the lagoon breeze on a hot evening.', 14000, 'lagoswater.jpeg', 2, false, 2),
  ('Signature Cocktails', 'Smoky Sunset', 'Mezcal smoke, blood orange and a slow, warm finish.',
   'Mezcal, blood orange, agave, bitters, orange peel', 'Built to be sipped while the sky turns orange over VI.', 15000, 'smokeysunset.jpeg', 4, false, 3),
  ('Signature Cocktails', 'Green Confetti', 'Fresh herbs, citrus and a sparkling top. A party in a glass.',
   'Vodka, basil, green apple, lime, prosecco', 'Made for celebrations, big or small.', 14000, 'greenconfetti.jpeg', null, false, 4),
  ('Signature Cocktails', 'Mango Margarita', 'Ripe mango and tequila with a gentle jalapeño heat and a chilli-salt rim.',
   'Tequila, mango, lime, jalapeño, chilli salt', 'Sweet first, spicy after. Just like the city.', 15000, 'mangomagarita.jpeg', 5, false, 5),
  -- Classic Cocktails
  ('Classic Cocktails', 'Gin & Tonic', 'Crisp gin, premium tonic, lime and juniper.', 'Gin, tonic water, lime, juniper', 'The classic, done properly.', 11000, 'gin.jpg', null, false, 1),
  ('Classic Cocktails', 'Aged Old Fashioned', 'Bourbon stirred down with house honey syrup aged three months.',
   'Bourbon, aged honey syrup, aromatic bitters, orange peel', 'We age the honey so you don''t have to wait.', 18000, 'of.jpg', 3, true, 2),
  ('Classic Cocktails', 'Martini', 'Ice-cold, dry and clean. Choose gin or vodka.', 'Gin or vodka, dry vermouth, olive or twist', 'Stirred, never rushed.', 13000, 'mtn.jpg', null, false, 3),
  ('Classic Cocktails', 'Whisky Sour', 'Silky foam, bright lemon, warm whisky.', 'Bourbon, lemon, sugar, egg white, bitters', 'Balanced, smooth, always a crowd favourite.', 13000, 'whiskysour.jpeg', null, false, 4),
  -- Mocktails
  ('Mocktails', 'Mint Lemonade', 'Fresh mint and lemon over crushed ice.', 'Lemon, mint, cane sugar, soda', 'Cool-down in a glass.', 7000, 'mintlemonade.jpeg', null, false, 1),
  ('Mocktails', 'Orange & Peach Iced Tea', 'Black tea brewed cold with orange and peach.', 'Black tea, orange, peach, honey', 'Slow-brewed every afternoon.', 7000, 'icetea.jpeg', null, false, 2),
  ('Mocktails', 'Fruit Punch', 'A tropical mix of pineapple, orange and grenadine.', 'Pineapple, orange, grenadine, lime', 'For the whole table.', 7500, null, null, false, 3),
  ('Mocktails', 'Zobo Spritz', 'Hibiscus, ginger and clove topped with soda.', 'Hibiscus, ginger, clove, pineapple, soda', 'A Naija favourite, dressed up.', 6500, null, null, true, 4),
  -- Fresh Juices
  ('Fresh Juices', 'Fresh Pineapple Juice', 'Pressed to order. Nothing added.', 'Pineapple', 'Fresh is best.', 5000, 'pineapple.jpeg', null, false, 1),
  ('Fresh Juices', 'Fresh Watermelon Juice', 'Pressed to order. Nothing added.', 'Watermelon', 'Fresh is best.', 5000, 'watermelon.jpeg', null, false, 2),
  ('Fresh Juices', 'Tiger Nut Drink', 'Creamy kunu aya with dates and coconut.', 'Tiger nut, dates, coconut', 'Made in house every morning.', 5500, null, null, false, 3),
  -- Straight Servings (per 50 ml)
  ('Straight Servings', 'Singleton 15', 'Rich, fruity Speyside single malt. 50 ml.', 'Single malt Scotch whisky', 'Dried fruit, toffee and a long sweet finish.', 22000, 'singleton.jpeg', null, false, 1),
  ('Straight Servings', 'Singleton 18', 'Deep and elegant with oak and spice. 50 ml.', 'Single malt Scotch whisky', 'For slow sipping.', 35000, 'sing18.jpeg', null, false, 2),
  ('Straight Servings', 'Lagavulin 12', 'Peat smoke and sea salt from Islay. 50 ml.', 'Single malt Scotch whisky', 'Bold and smoky.', 30000, 'lagavulin.jpeg', null, false, 3),
  ('Straight Servings', 'Oban 14', 'Coastal, honeyed and gently smoky. 50 ml.', 'Single malt Scotch whisky', 'A West Highland classic.', 28000, 'oban.jpeg', null, false, 4),
  ('Straight Servings', 'Talisker 10', 'Peppery, maritime and warming. 50 ml.', 'Single malt Scotch whisky', 'Made by the sea.', 26000, 'talisker.jpeg', null, false, 5),
  ('Straight Servings', 'Johnnie Walker Gold Label', 'Creamy honey and vanilla. 50 ml.', 'Blended Scotch whisky', 'Celebration in a glass.', 30000, 'goldlabel.jpeg', null, false, 6),
  ('Straight Servings', 'Johnnie Walker Blue Label', 'Velvety, layered and rare. 50 ml.', 'Blended Scotch whisky', 'For the big moments.', 75000, 'bluelabel.jpeg', null, false, 7),
  ('Straight Servings', 'Don Julio 1942', 'Caramel, vanilla and roasted agave. 50 ml.', 'Añejo tequila', 'Aged for at least two and a half years.', 65000, 'don.jpeg', null, false, 8),
  -- Beer & Stout
  ('Beer & Stout', 'Guinness Foreign Extra', 'Bold, bitter and ice cold.', 'Stout', 'A Lagos staple.', 4000, 'guinness.jpeg', null, false, 1),
  ('Beer & Stout', 'Star Lager', 'Crisp and refreshing.', 'Lager', 'Ice cold, always.', 3500, null, null, false, 2),
  ('Beer & Stout', 'Heineken', 'Clean and easy-drinking.', 'Lager', 'Ice cold, always.', 4000, null, null, false, 3),
  -- Small Chops
  ('Small Chops', 'Small Chops Platter', 'Puff-puff, samosa, spring rolls and peppered gizzard.', 'Flour, beef, vegetables, gizzard, pepper sauce', 'Party favourites to share.', 12000, null, null, true, 1),
  ('Small Chops', 'Beef Suya', 'Thin-sliced beef, yaji spice, onions and tomatoes.', 'Beef, yaji spice, onion, tomato', 'Grilled over open flame.', 9500, null, 6, false, 2),
  ('Small Chops', 'Peppered Gizzard', 'Tossed in a smoky pepper sauce.', 'Chicken gizzard, scotch bonnet, onion', 'Perfect with a cold one.', 8000, null, null, false, 3),
  -- Grills
  ('Grills', 'Grilled Chicken Wings', 'Charred wings with a honey-pepper glaze.', 'Chicken wings, honey, scotch bonnet, garlic', 'Sticky, smoky, spicy.', 12000, null, null, false, 1),
  ('Grills', 'Asun', 'Spicy grilled goat meat with peppers and onions.', 'Goat meat, scotch bonnet, onion', 'A lounge essential.', 11000, null, null, false, 2),
  ('Grills', 'Grilled Croaker', 'Whole croaker fish with pepper sauce and plantain.', 'Croaker fish, pepper sauce, plantain', 'Feeds two.', 22000, null, null, false, 3),
  -- Mains
  ('Mains', 'Smoky Party Jollof & Chicken', 'Firewood jollof with grilled chicken and plantain.', 'Rice, tomato, pepper, chicken, plantain', 'The one everyone argues about.', 14000, null, null, false, 1),
  ('Mains', 'Fried Rice & Turkey', 'Nigerian fried rice with peppered turkey.', 'Rice, vegetables, turkey', 'A Sunday classic, every day.', 15000, null, null, false, 2),
  ('Mains', 'Gizdodo', 'Gizzard and fried plantain in pepper sauce.', 'Gizzard, plantain, pepper sauce', 'Sweet, spicy, very moreish.', 10000, null, null, false, 3)
) as i(section, name, description, ingredients, story, naira, photo, rank, pick, sort)
join public.menu_sections s on s.name = i.section;

-- ── Create Your Drink options ──────────────────────────────────────────────
insert into public.drink_options (type, name, price_kobo, color, sort_order, is_sample) values
  ('base', 'Vodka',            300000, '#dfe6ea', 1, true),
  ('base', 'Gin',              300000, '#d6e4da', 2, true),
  ('base', 'White Rum',        300000, '#efe8d8', 3, true),
  ('base', 'Tequila',          400000, '#eed9a0', 4, true),
  ('base', 'Bourbon',          450000, '#b8692a', 5, true),
  ('base', 'No spirit',             0, '#e9e9e9', 6, true),
  ('flavour', 'Passion fruit',  50000, '#f2b705', 1, true),
  ('flavour', 'Lime',           50000, '#9ccc3d', 2, true),
  ('flavour', 'Mango',          50000, '#ffad42', 3, true),
  ('flavour', 'Pineapple',      50000, '#f4d03f', 4, true),
  ('flavour', 'Watermelon',     50000, '#ff6b7a', 5, true),
  ('flavour', 'Hibiscus',       60000, '#a4133c', 6, true),
  ('flavour', 'Ginger',         50000, '#d9a55b', 7, true),
  ('flavour', 'Cream',          80000, '#f4ecdd', 8, true),
  ('flavour', 'Coffee',         70000, '#4b2e1e', 9, true),
  ('add_on', 'Extra shot',     150000, '#ffffff', 1, true),
  ('add_on', 'Soda top',        50000, '#ffffff', 2, true),
  ('add_on', 'Fresh mint',      30000, '#4caf50', 3, true),
  ('add_on', 'Chilli rim',      30000, '#d32f2f', 4, true),
  ('add_on', 'Honey',           40000, '#e6a817', 5, true),
  ('add_on', 'Gold shimmer',   200000, '#c9a84c', 6, true);

-- Blocked pairs: citrus curdles cream; a mocktail can't take an extra shot.
insert into public.drink_option_rules (option_id, disallowed_option_id)
select a.id, b.id
from (values ('Lime', 'Cream'), ('Pineapple', 'Cream'), ('Passion fruit', 'Cream'),
             ('Watermelon', 'Coffee'), ('No spirit', 'Extra shot')) as r(a, b)
join public.drink_options a on a.name = r.a
join public.drink_options b on b.name = r.b;

-- ── Cocktail of the Month ──────────────────────────────────────────────────
insert into public.featured_drinks (menu_item_id, headline, start_date, end_date, is_sample)
select id, 'Dark, creamy and ice cold: stout meets Black Label and cold brew.', date '2026-12-01', date '2026-12-31', true
from public.menu_items where name = 'Guinness Martini';
insert into public.featured_drinks (menu_item_id, headline, start_date, end_date, is_sample)
select id, 'Smoke, blood orange and a slow warm finish.', date '2027-01-01', date '2027-01-31', true
from public.menu_items where name = 'Smoky Sunset';

-- ── Sample guests and members (membership is dummy until M3) ───────────────
insert into public.guests (phone, name, is_sample) values
  ('+2348000000101', 'Ada', true),
  ('+2348000000102', 'Tunde', true),
  ('+2348000000103', 'Zainab', true),
  ('+2348000000104', 'Kelechi', true),
  ('+2348000000105', 'Seyi', true),
  ('+2348000000106', 'Ifeoma', true);

insert into public.members (guest_id, level, points_balance, is_sample, joined_at)
select g.id, m.level, m.points, true, now() - (m.days || ' days')::interval
from (values ('+2348000000101', 'Gold', 2450, 120), ('+2348000000102', 'Black', 9800, 400),
             ('+2348000000103', 'Classic', 320, 14), ('+2348000000106', 'Gold', 3100, 210)) as m(phone, level, points, days)
join public.guests g on g.phone = m.phone;

commit;
