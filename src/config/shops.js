/**
 * The shops a till can sign in to. branch_id matches pos_shops.branch_id in
 * Supabase (same rows Karkhana uses). Grouped by business for the picker.
 *
 * Kept here, not loaded from the database, because the sign-in screen runs
 * before anyone is logged in and the pos_shops table is not public.
 */
export const SHOP_GROUPS = [
  {
    business: "TopShop",
    shops: [
      { id: 1, name: "Top Shop Fortress" },
      { id: 2, name: "Top Shop Ravi Road" },
      { id: 3, name: "Top Shop Paragon" },
      { id: 4, name: "Top Shop MOD" },
      { id: 5, name: "Top Shop Thokar" },
      { id: 6, name: "Top Shop DHA" },
    ],
  },
  {
    business: "Fashion Collection",
    shops: [
      { id: 10, name: "Fashion Collection Paragon" },
      { id: 11, name: "Fashion Collection DHA" },
    ],
  },
  {
    business: "Office",
    shops: [{ id: 13, name: "Head Office" }],
  },
];

export const ALL_SHOPS = SHOP_GROUPS.flatMap((g) => g.shops);

export const findShop = (id) => ALL_SHOPS.find((s) => String(s.id) === String(id)) ?? null;

/** "TopShop", "Fashion Collection" or "Office" for a shop id. */
export const businessOf = (id) =>
  SHOP_GROUPS.find((g) => g.shops.some((s) => String(s.id) === String(id)))?.business ?? null;
