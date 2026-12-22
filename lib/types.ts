// Shapes passed from the server to screens. Money is integer kobo.

export type Station = "bar" | "kitchen";
export type DrinkOptionType = "base" | "flavour" | "add_on";
export type LineStatus = "sent" | "preparing" | "ready" | "served" | "collected" | "removed" | "voided";
export type OrderStatus = "awaiting_payment" | "awaiting_confirmation" | "sent" | "completed" | "rejected" | "cancelled";
export type TableStatus = "free" | "open" | "bill_requested";
export type StaffRole = "waiter" | "bar" | "kitchen" | "manager" | "reservation_manager";

export type MenuItem = {
  id: string;
  sectionId: string;
  sectionName: string;
  name: string;
  description: string;
  ingredients: string;
  story: string;
  priceKobo: number;
  photo: string | null;
  station: Station;
  isStaffPick: boolean;
  bestSellerRank: number | null;
  /** I-04: the ingredient that can't cover one more ("Out of lime tonight"), or null. Sold out: can't be added. */
  soldOut: string | null;
};

export type MenuSection = { id: string; name: string; station: Station; items: MenuItem[] };

/** `soldOut`: the ingredient that can't cover one more (I-04), or null; the choice is greyed out. */
export type DrinkOption = { id: string; type: DrinkOptionType; name: string; priceKobo: number; color: string; soldOut: string | null };

export type Featured = { item: MenuItem; headline: string };

export type Menu = {
  sections: MenuSection[];
  bestSellers: MenuItem[];
  featured: Featured | null;
  drinkOptions: DrinkOption[];
  rules: [string, string][];
};

/** A line in a guest's cart before it is sent. Prices here are for display; the server re-reads them. */
export type CartLine = {
  key: string;
  menuItemId?: string;
  optionIds?: string[];
  name: string;
  detail?: string;
  unitPriceKobo: number;
  quantity: number;
  notes?: string;
  photo?: string | null;
};

export type BillLine = {
  id: string;
  orderId: string;
  orderNumber: number;
  orderStatus: OrderStatus;
  name: string;
  options: string[];
  quantity: number;
  unitPriceKobo: number;
  status: LineStatus;
  notes: string | null;
  station: Station;
  placedBy: string | null;
  placedByGuestId: string | null;
  createdAt: string;
  voidPending: boolean;
};
