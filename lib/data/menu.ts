import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/supabase/server";
import type { DrinkOption, Menu, MenuItem, MenuSection, Station } from "@/lib/types";

type ItemRow = {
  id: string;
  section_id: string;
  name: string;
  description: string;
  ingredients: string;
  story: string;
  price_kobo: number;
  photo_public_id: string | null;
  station: Station | null;
  is_staff_pick: boolean;
  best_seller_rank: number | null;
  sort_order: number;
};

/** How long a cached menu can be served, in seconds. `useLive` refreshes a second time this long after a menu ping. */
const MENU_EXPIRE_S = 4;

/**
 * The guest-facing menu: available items only, best sellers first, Cocktail of the Month for today (Lagos).
 *
 * Cached for a few seconds on the server (agreed 22 Dec, code review): on a busy night every ping refreshes ~60 phones
 * and tablets at once, and they now share one read of the menu instead of five queries each. Menu changes still show
 * within 5 s: an entry is never served past `expire`, and a `menu` ping refreshes again once that has passed.
 */
export async function getMenu(): Promise<Menu> {
  "use cache";
  cacheTag("menu");
  cacheLife({ stale: 30, revalidate: 2, expire: MENU_EXPIRE_S });
  const supabase = db();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

  const [sectionsRes, itemsRes, optionsRes, rulesRes, featuredRes] = await Promise.all([
    supabase.from("menu_sections").select("id, name, default_station, sort_order").order("sort_order"),
    supabase
      .from("menu_items")
      .select("id, section_id, name, description, ingredients, story, price_kobo, photo_public_id, station, is_staff_pick, best_seller_rank, sort_order")
      .eq("available", true)
      .order("sort_order"),
    supabase.from("drink_options").select("id, type, name, price_kobo, color, sort_order").eq("available", true).order("sort_order"),
    supabase.from("drink_option_rules").select("option_id, disallowed_option_id"),
    supabase.from("featured_drinks").select("menu_item_id, headline").lte("start_date", today).gte("end_date", today).limit(1),
  ]);
  for (const res of [sectionsRes, itemsRes, optionsRes, rulesRes, featuredRes]) {
    if (res.error) throw new Error(`Menu load failed: ${res.error.message}`);
  }

  const sectionRows = sectionsRes.data ?? [];
  const sectionById = new Map(sectionRows.map((s) => [s.id as string, s]));
  const items: MenuItem[] = ((itemsRes.data ?? []) as ItemRow[]).flatMap((row) => {
    const section = sectionById.get(row.section_id);
    if (!section) return [];
    return [
      {
        id: row.id,
        sectionId: row.section_id,
        sectionName: section.name as string,
        name: row.name,
        description: row.description,
        ingredients: row.ingredients,
        story: row.story,
        priceKobo: row.price_kobo,
        photo: row.photo_public_id,
        station: row.station ?? (section.default_station as Station),
        isStaffPick: row.is_staff_pick,
        bestSellerRank: row.best_seller_rank,
      },
    ];
  });

  const sections: MenuSection[] = sectionRows
    .map((s) => ({
      id: s.id as string,
      name: s.name as string,
      station: s.default_station as Station,
      items: items.filter((i) => i.sectionId === s.id),
    }))
    .filter((s) => s.items.length > 0);

  const bestSellers = items
    .filter((i) => i.bestSellerRank !== null)
    .sort((a, b) => (a.bestSellerRank ?? 0) - (b.bestSellerRank ?? 0));

  const drinkOptions: DrinkOption[] = (optionsRes.data ?? []).map((o) => ({
    id: o.id as string,
    type: o.type as DrinkOption["type"],
    name: o.name as string,
    priceKobo: o.price_kobo as number,
    color: o.color as string,
  }));

  const featuredRow = featuredRes.data?.[0];
  const featuredItem = featuredRow ? items.find((i) => i.id === featuredRow.menu_item_id) : undefined;

  return {
    sections,
    bestSellers,
    featured: featuredItem ? { item: featuredItem, headline: featuredRow!.headline as string } : null,
    drinkOptions,
    rules: (rulesRes.data ?? []).map((r) => [r.option_id as string, r.disallowed_option_id as string]),
  };
}
