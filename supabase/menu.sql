-- The lounge's real menu (No. 8 Reserve food and drinks menu, received 17 Dec 2026). Real content: is_sample = false.
-- It replaces the sample menu: the sample sections and items (and the sample Cocktail of the Month) are deleted. Order
-- lines keep their copied names and prices, so past bills don't change.
-- Run after the migrations and seed.sql; run supabase/demo-floor.sql after it if you want demo activity. Re-running it
-- rebuilds the menu from this file, so it refuses once real staff exist (after launch, edit the menu from the dashboard).
--
-- Prices are as printed. The cocktail, shots, mocktail and platter pages print prices in thousands of naira
-- ("All prices are in thousand Naira"): 20 is ₦20,000 and 24.5 is ₦24,500. Spirits, wines and champagnes are by the bottle.
-- Photos: bottle and drink photos from the lounge's own site where one matches; the rest show a placeholder until
-- Cloudinary photos are added. Best sellers and the Cocktail of the Month are placeholders until the owner chooses.

begin;

do $$
begin
  if exists (select 1 from public.staff where not is_sample) then
    raise exception 'Real staff exist, so the lounge is live: change the menu from the dashboard, not this file.';
  end if;
end $$;

delete from public.featured_drinks;
delete from public.menu_items;
delete from public.menu_sections;

insert into public.menu_sections (name, default_station, sort_order) values
  ('Signature Cocktails',        'bar',      1),
  ('Classic Cocktails',          'bar',      2),
  ('Tequila Cocktails',          'bar',      3),
  ('Martinis',                   'bar',      4),
  ('Shots',                      'bar',      5),
  ('Mocktails & Soft Drinks',    'bar',      6),
  ('Starters',                   'kitchen',  7),
  ('Platters',                   'kitchen',  8),
  ('Sides',                      'kitchen',  9),
  ('Sauces',                     'kitchen', 10),
  ('Desserts',                   'kitchen', 11),
  ('Whiskey',                    'bar',     12),
  ('Tequila',                    'bar',     13),
  ('Gin, Vodka & Rum',           'bar',     14),
  ('Liqueurs',                   'bar',     15),
  ('Champagne',                  'bar',     16),
  ('Red Wine',                   'bar',     17),
  ('Rosé & White Wine',          'bar',     18),
  ('Cigars & Shisha',            'bar',     19);

-- photo: a file on the lounge's site, or null for a placeholder.
insert into public.menu_items (section_id, name, description, price_kobo, photo_public_id, best_seller_rank, sort_order)
select s.id, i.name, i.description, (i.naira * 100)::integer,
       case when i.photo is null then null else 'https://www.celebr8lyfe.click/image/' || i.photo end,
       i.rank, i.sort
from (values
  -- Signature Cocktails
  ('Signature Cocktails', 'Smokey Rose', 'Slow, sultry Scotch, rosemary cordial, orange bitters, saline. Earthy, aromatic, balanced.', 25000, null, null::int, 1),
  ('Signature Cocktails', 'Elderflower Spritz', 'Gin, elderflower liqueur, grapefruit, lemon, simple syrup, elderflower soda. Light, floral.', 24500, null, null, 2),
  ('Signature Cocktails', 'Lavender Falls', 'Gin, lemongrass tea, lavender syrup, lemon, crème de cassis. Fragrant, bright, berry finish.', 25000, null, null, 3),
  ('Signature Cocktails', 'Las Gidi Baddie', 'Vodka, apple juice, lemon, Rodo and Shombo syrup, orange zest, saline. Sweet, bright, dangerous.', 23500, null, null, 4),
  ('Signature Cocktails', 'Cinna Boss', 'Bold Scotch, cinnamon syrup, alligator pepper tincture, bitters, saline. Rich, smoky, bold.', 25000, null, null, 5),
  ('Signature Cocktails', 'Phoenix', 'Tequila, charred pineapple, macadamia syrup, lemon, club soda, grenadine. Smoky, tropical.', 24000, null, null, 6),
  ('Signature Cocktails', 'Oba', 'Vanilla Scotch, star anise tincture, caramel syrup, saline, cocoa bitters. Warm, deep, smooth.', 26000, null, null, 7),
  -- Classic Cocktails
  ('Classic Cocktails', 'Negroni', 'Gin, Campari, sweet vermouth, orange zest.', 20000, null, 1, 1),
  ('Classic Cocktails', 'Aperol Spritz', 'Aperol, Prosecco, club soda, orange zest.', 20000, null, null, 2),
  ('Classic Cocktails', 'Moscow Mule', 'Vodka, lime, ginger beer, mint.', 20000, null, null, 3),
  ('Classic Cocktails', 'Caipiroska', 'Vodka, cane sugar, limes.', 20000, null, null, 4),
  ('Classic Cocktails', 'Whiskey Sour', 'Whiskey, sweet and sour, orange wheel.', 20000, 'whiskysour.jpeg', null, 5),
  ('Classic Cocktails', 'Old Fashioned', 'Whiskey, brown sugar, aromatic bitters, orange zest, maraschino cherry.', 20000, 'of.jpg', 3, 6),
  ('Classic Cocktails', 'Gin Basil', 'Gin, basil leaves, sweet and sour.', 20000, null, null, 7),
  ('Classic Cocktails', 'Tom Collins', 'Gin, sweet and sour, club soda, lemon wheel.', 20000, null, null, 8),
  ('Classic Cocktails', 'Blue Hawaiian', 'Rum, cream of coconut, blue curaçao, pineapple.', 20000, null, null, 9),
  -- Tequila Cocktails
  ('Tequila Cocktails', 'Margarita', 'Tequila, orange liqueur, lime. Ask your server for the flavours available.', 20000, 'mangomagarita.jpeg', 5, 1),
  ('Tequila Cocktails', 'Paloma', 'Tequila, fresh grapefruit, lemon juice, sugar syrup.', 20000, null, 4, 2),
  ('Tequila Cocktails', 'Jungle Bird', 'Gold tequila, Campari, agave, lime, pineapple.', 23000, null, 2, 3),
  -- Martinis
  ('Martinis', 'Dirty Martini', 'Extra dry vermouth, vodka, olive brine, olives.', 20000, 'mtn.jpg', null, 1),
  ('Martinis', 'Baileys Espresso Martini', 'Vodka, Kahlúa, Baileys, espresso.', 20000, null, null, 2),
  ('Martinis', 'Pornstar Martini', 'Fresh passion fruit, vodka, Passoã, passion fruit purée, pineapple, Prosecco.', 20000, null, null, 3),
  -- Shots
  ('Shots', 'B52', '', 15000, null, null, 1),
  ('Shots', 'B54', '', 15000, null, null, 2),
  ('Shots', 'Blowjob', '', 15000, null, null, 3),
  -- Mocktails & Soft Drinks
  ('Mocktails & Soft Drinks', 'Chapman', 'Fanta, orange, Sprite, grenadine, bitters.', 10000, null, null, 1),
  ('Mocktails & Soft Drinks', 'Monique', 'Fresh green apple, mint leaves, apple.', 12000, null, null, 2),
  ('Mocktails & Soft Drinks', 'Sheri', 'Mango purée, passion fruit purée, lemon juice, Sprite.', 12000, null, null, 3),
  ('Mocktails & Soft Drinks', 'Juice Pitcher', '', 10000, null, null, 4),
  ('Mocktails & Soft Drinks', 'Soda or Energy Drink', 'Sodas, flavoured sodas and energy drinks. Say which in the note for the bar.', 10000, null, null, 5),
  -- Starters
  ('Starters', 'Bejeweled Tomato Bruschetta', 'Toasted bread topped with cherry tomato, garlic, basil and Parmesan cheese.', 15000, null, null, 1),
  ('Starters', 'Birista Shredded Onion', 'Pane shredded onion flower marinated with paprika, soya and chilli, served with a mint yoghurt dip.', 15000, null, null, 2),
  ('Starters', 'Arches Calamari', 'Deep-fried breaded calamari with vegetable and chilli paste.', 25500, null, null, 3),
  ('Starters', 'Wild Duke Wild Mushrooms', 'An assortment of wild mushrooms sautéed with coconut cream, with toasted bread.', 25000, null, null, 4),
  ('Starters', 'Sebastian Roulade Spring Rolls (4 pcs)', 'Fried filo pastry stuffed with fresh vegetables and prawns, served with teriyaki and chilli sauce.', 15000, null, null, 5),
  ('Starters', 'Guillotine Mild or Spicy Chicken', 'Deep-fried butter chicken tenders mixed with dynamite sauce. Say mild or spicy in the note.', 15000, null, null, 6),
  ('Starters', 'Mosaic Plantain Croquette', 'Breaded, deep-fried mashed plantain balls mixed with honey, served on a bed of avocado mousse and chilli.', 12000, null, null, 7),
  ('Starters', 'Samosa', 'Fried pastry stuffed with seasoned meat or chicken.', 10500, null, null, 8),
  ('Starters', 'Beef Suya', 'Served with tomato slices, onions and bread.', 19000, null, 6, 9),
  ('Starters', 'Chicken Suya', 'Served with tomato slices, onions and bread.', 17000, null, null, 10),
  ('Starters', 'Prawn Suya', 'Served with tomato slices, onions and bread.', 25000, null, null, 11),
  ('Starters', 'Turkey Wings', 'Marinated grilled turkey wings, served with a side of chilli sauce.', 22500, null, null, 12),
  -- Platters
  ('Platters', 'Yagi Suya Mixed Grill Platter', 'South African beef, lamb chops, chicken.', 165000, null, null, 1),
  ('Platters', 'Celebr8-Lyfe Seafood Platter', 'Grilled fish fillet, jumbo prawns, peppered snail, grilled calamari, corn on the cob, mini slider, fried plantain.', 220000, null, null, 2),
  ('Platters', 'Mix Grill Platter', 'Lamb chops, beef suya, beef kebab, chicken wings and thigh, jumbo prawns, corn on the cob, mini slider, fried plantain and sweet potatoes.', 250000, null, null, 3),
  ('Platters', 'Bazar Fire', '10 pcs grilled chicken wings, yam fries, dips, peppered snails, peppered asun.', 40000, null, null, 4),
  ('Platters', 'Triumphant Platter', '4 pcs beef burgers, 2 sets lamb chops, 8 pcs chicken wings, 4 pcs jumbo prawns, 4 pcs peppered snails, a platter of 2 sides and dips.', 60500, null, null, 5),
  -- Sides
  ('Sides', 'French Fries', '', 10000, null, null, 1),
  ('Sides', 'Potato Mash', '', 10000, null, null, 2),
  ('Sides', 'Sautéed Vegetables', '', 10500, null, null, 3),
  ('Sides', 'Fried Plantain', '', 10500, null, null, 4),
  ('Sides', 'Basmati White Rice', '', 8500, null, null, 5),
  ('Sides', 'Jollof Rice', '', 8500, null, null, 6),
  -- Sauces
  ('Sauces', 'Pepper Sauce', '', 5000, null, null, 1),
  ('Sauces', 'Mushroom Sauce', '', 5000, null, null, 2),
  ('Sauces', 'Red Wine Sauce', '', 5000, null, null, 3),
  -- Desserts
  ('Desserts', 'Signature Cheesecake', 'Non-baked cheesecake with a digestive crust and a strawberry-mint coulis.', 20500, null, null, 1),
  ('Desserts', 'Bouquet Pain Perdu', 'Our homemade brioche with caramel sauce and vanilla ice cream.', 17500, null, null, 2),
  -- Whiskey (bottles)
  ('Whiskey', 'Johnnie Walker Gold Reserve', 'Honeyed blend with tropical fruit and vanilla. Smooth and elegant.', 162500, 'goldlabel.jpeg', null, 1),
  ('Whiskey', 'Johnnie Walker Green Label 15 Years', 'Blended malt, coastal peat, gentle smoke, soft fruit. Balanced and well-integrated.', 225000, 'green-label.jpeg', null, 2),
  ('Whiskey', 'Johnnie Walker 18 Years', 'Rich blend of up to 18 whiskies, opulent spice, sweet fruit, creamy finish.', 387500, null, null, 3),
  ('Whiskey', 'Johnnie Walker Blue Label', 'One in 10,000 casks. Vanilla, honey, rose petals, dried fruits, velvety chocolate finish.', 875000, 'bluelabel.jpeg', null, 4),
  ('Whiskey', 'Johnnie Walker Ghost & Rare', 'Blend from closed distilleries with rare malts. A taste of liquid history.', 1250000, null, null, 5),
  ('Whiskey', 'Singleton 12 Years', 'Smooth, brown sugar, soft cooked apples, creamy toffee. American oak.', 136250, null, null, 6),
  ('Whiskey', 'Singleton 15 Years', 'Toffee apples, honeycomb, red berries, chestnuts, golden syrup. Spicy finish.', 225000, 'singleton.jpeg', null, 7),
  ('Whiskey', 'Singleton 18 Years', 'Sweet stewed fruits, berries, dark toffee, silky honey. Balanced, vanilla and caramel.', 550000, 'sing18.jpeg', null, 8),
  ('Whiskey', 'Singleton Glen Ord 17 Years', 'Special Release. Baked orchard fruits, toasted hazelnuts, vanilla custard, honeyed malt, long warming finish.', 837500, 's17.jpeg', null, 9),
  ('Whiskey', 'Teaninich 8 Years', 'Special Release. Spicy toffee, cinnamon and clove, balanced by bold oak. Rich and warming.', 429250, 'tean.jpeg', null, 10),
  ('Whiskey', 'Lagavulin 12 Years', 'Special Release. Bold and phenolic. Smouldering peat, wood ash, maritime notes. Long, smoky finish.', 675000, 'lagavulin.jpeg', null, 11),
  ('Whiskey', 'Talisker 14 Years', 'Special Release. Maritime and smoky. Sea spray, bonfire ash, black pepper. Salted caramel, grilled tropical fruit.', 650000, 'talisker.jpeg', null, 12),
  ('Whiskey', 'Roseisle 14 Years', 'Special Release. Vibrant and rich. Green apple, pear skin, honeysuckle. Buttery shortbread, honeycomb, malty depth.', 771000, 'rose.jpeg', null, 13),
  ('Whiskey', 'Clynelish 18 Years', 'Special Release. Tropical profile. Pineapple, mango, lychee, smooth waxy texture, hint of vanilla. Creamy, sunny, chalky mineral dryness.', 837500, 'clyn.jpeg', null, 14),
  ('Whiskey', 'Dailuaine 21 Years', 'Special Release. Rich, sherried. Sultanas, roasted chestnuts, cherries dipped in dark chocolate. Long, spicy ginger finish.', 875000, 'dai.jpeg', null, 15),
  -- Tequila (bottles)
  ('Tequila', 'Casamigos Blanco', 'Crisp citrus and agave elegance. Fresh citrus, sweet agave, hint of vanilla. Crisp and refreshing.', 225000, null, null, 1),
  ('Tequila', 'Casamigos Reposado', 'Smooth, silky and balanced. Caramel, cocoa, citrus, agave. Smooth and velvety.', 275000, null, null, 2),
  ('Tequila', 'Casamigos Añejo', 'Rich, smooth and complex: aged oak, vanilla, caramel, toasted coconut. Aged 14 months.', 300000, null, null, 3),
  ('Tequila', 'Don Julio Blanco', 'Crisp citrus and agave brightness. Crisp agave, citrus, subtle honeyed sweetness. Fresh and versatile.', 350000, null, null, 4),
  ('Tequila', 'Don Julio Reposado', 'Golden spice and agave warmth. Mellow lemon citrus, spice, ripe stone fruit, dark chocolate, vanilla and light cinnamon. Silky warm finish.', 362500, null, null, 5),
  ('Tequila', 'Don Julio Añejo', 'Smooth oak and honey elegance. Cooked agave, oak-infused butterscotch, hints of vanilla. Smooth and full-bodied.', 400000, null, null, 6),
  ('Tequila', 'Don Julio 1942', 'Golden liquid gold. Warm oak, vanilla, caramel, tropical fruit, agave. Silky and smooth.', 875000, 'don.jpeg', null, 7),
  -- Gin, Vodka & Rum (bottles)
  ('Gin, Vodka & Rum', 'Tanqueray No. Ten', 'Gin crafted in small batches with fresh whole grapefruits, oranges, limes and chamomile flowers. Ultra-premium.', 146750, 'gin.jpg', null, 1),
  ('Gin, Vodka & Rum', 'Cîroc Original Vodka 1L', 'Crisp French elegance. Fine French grapes, distilled five times, smooth and pure.', 105000, null, null, 2),
  ('Gin, Vodka & Rum', 'Cîroc Pineapple', 'Tropical elegance redefined. Sun-ripened pineapple, fine French grapes, smooth and sophisticated.', 160000, null, null, 3),
  ('Gin, Vodka & Rum', 'Cîroc Red Berry', 'Silky fruit-infused luxury. French grape spirit, vibrant red fruit brightness.', 130000, null, null, 4),
  ('Gin, Vodka & Rum', 'Ketel One Vodka', 'Crisp and smooth, lively citrus freshness, silky softness.', 80000, null, null, 5),
  ('Gin, Vodka & Rum', 'Zacapa', 'Luxurious aged rum from Guatemala. Solera system, depth and sweetness.', 312500, null, null, 6),
  -- Liqueurs (bottles)
  ('Liqueurs', 'Baileys Original', 'The original Irish cream icon. Rich Irish cream with fine whisky, smooth and satisfying.', 75500, null, null, 1),
  ('Liqueurs', 'Baileys Salted Caramel', 'Velvety caramel indulgence. Rich Irish cream and velvety salted caramel.', 75500, null, null, 2),
  ('Liqueurs', 'Baileys Strawberry', 'Luscious berry and vanilla delight. Strawberries and rich Irish cream, sweet and indulgent.', 75500, null, null, 3),
  -- Champagne (bottles)
  ('Champagne', 'Laurent-Perrier La Cuvée', '', 400000, null, null, 1),
  ('Champagne', 'Ruinart Blanc de Blancs', '', 783500, null, null, 2),
  ('Champagne', 'Dom Pérignon 2013', '', 1487500, null, null, 3),
  ('Champagne', 'Krug Grande Cuvée 172', '', 1750000, null, null, 4),
  -- Red Wine (bottles)
  ('Red Wine', 'Lacoste-Borie Pauillac 2018', '', 204250, null, null, 1),
  ('Red Wine', 'Châteauneuf-du-Pape Rouge 2020', '', 279250, null, null, 2),
  ('Red Wine', 'Pommard Vieilles Boulanger 2018', '', 291750, null, null, 3),
  ('Red Wine', 'Gevrey-Chambertin Château de 2020', '', 379250, null, null, 4),
  ('Red Wine', 'Brunello di Montalcino 2018', '', 421000, null, null, 5),
  ('Red Wine', 'Chianti Classico Riserva 2014', '', 421000, null, null, 6),
  ('Red Wine', 'Barolo Vigna Rionda Luigi 2015', '', 896000, null, null, 7),
  ('Red Wine', 'Barolo Pira Roagna 2017', '', 1279250, null, null, 8),
  ('Red Wine', 'VHR Vine Hill Ranch Napa 2020', '', 1858500, null, null, 9),
  -- Rosé & White Wine (bottles)
  ('Rosé & White Wine', 'Whispering Angel Rosé 2023', 'Château d''Esclans, Provence.', 175000, null, null, 1),
  ('Rosé & White Wine', 'Chablis Domaine Prieur Saint 2024', '', 133500, null, null, 2),
  ('Rosé & White Wine', 'Grande Sauvignon Marlborough 2023', '', 146000, null, null, 3),
  ('Rosé & White Wine', 'Bourgogne Chardonnay Domaine 2023', '', 150000, null, null, 4),
  ('Rosé & White Wine', 'Sancerre Les Calcaires Luc 2022', '', 191700, null, null, 5),
  ('Rosé & White Wine', 'Bourgogne Blanc Château de 2022', '', 366750, null, null, 6),
  ('Rosé & White Wine', 'Chassagne-Montrachet CNVTS 2022', '', 616750, null, null, 7),
  -- Cigars & Shisha (served from the bar)
  ('Cigars & Shisha', 'Macanudo Inspirado Black Robusto', '', 32200, null, null, 1),
  ('Cigars & Shisha', 'Silencio Red Dot Robusto', '', 30200, null, null, 2),
  ('Cigars & Shisha', 'Balmoral Añejo XO Petit Robusto Flagtail', '', 25200, null, null, 3),
  ('Cigars & Shisha', 'Diesel Barrel Aged Robusto', '', 30320, null, null, 4),
  ('Cigars & Shisha', 'CAO World Sampler', '', 30800, null, null, 5),
  ('Cigars & Shisha', 'Don Tomás Clásico Allegro Tube', '', 31000, null, null, 6),
  ('Cigars & Shisha', 'CAO Pilón Toro', '', 35000, null, null, 7),
  ('Cigars & Shisha', 'Diesel Barrel Aged Toro', '', 24600, null, null, 8),
  ('Cigars & Shisha', 'Silencio Red Dot Churchill', '', 28600, null, null, 9),
  ('Cigars & Shisha', 'Macanudo Inspirado Robusto Sampler', '', 32400, null, null, 10),
  ('Cigars & Shisha', 'Balmoral Añejo XO Oscuro Gran Toro', '', 33000, null, null, 11),
  ('Cigars & Shisha', 'Balmoral Añejo XO Rothschild Masivo', '', 33600, null, null, 12),
  ('Cigars & Shisha', 'CAO Champion Sampler', '', 34000, null, null, 13),
  ('Cigars & Shisha', 'Balmoral Añejo XO Oscuro Rothschild Masivo', '', 34000, null, null, 14),
  ('Cigars & Shisha', 'Shisha', 'Ask your tobacconist for flavours and preferences.', 35000, null, null, 15)
) as i(section, name, description, naira, photo, rank, sort)
join public.menu_sections s on s.name = i.section;

-- Cocktail of the Month: a placeholder pick (it has a photo) until the owner chooses. Marked sample so it is cleared
-- with the other sample rows before launch.
insert into public.featured_drinks (menu_item_id, headline, start_date, end_date, is_sample)
select id, 'Tequila, orange liqueur and lime. Ask your server for this month''s flavours.', date '2026-12-01', date '2026-12-31', true
from public.menu_items where name = 'Margarita';

commit;
