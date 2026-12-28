/**
 * The POS menu and the home quick actions, in one place. Every screen here is
 * built; add a new one by adding a route in App.jsx and an item here.
 * `need` says which access a screen needs: "stock" (shop manager: GRN, stock,
 * inventory), "reports", or "manage" (Head Office only). No `need` = every login.
 */
export const NAV_GROUPS = [
  {
    label: "Till",
    items: [
      { key: "home", label: "Dashboard", icon: "home", to: "/till" },
      { key: "sale", label: "New sale", icon: "cart", to: "/till/sale" },
      { key: "sales", label: "Shop sales", icon: "ledger", to: "/till/sales" },
    ],
  },
  {
    label: "Stock",
    items: [
      { key: "stock", label: "Shop stock", icon: "box", to: "/till/stock" },
      { key: "receive", label: "Receive / GRN", icon: "receive", to: "/till/receive", need: "stock" },
      { key: "send", label: "Send to shop", icon: "send", to: "/till/send", need: "manage" },
      { key: "transfers", label: "Transfers", icon: "truck", to: "/till/transfers", need: "stock" },
      { key: "products", label: "Products", icon: "tag", to: "/till/products", need: "stock" },
      { key: "ledger", label: "Stock ledger", icon: "grid", to: "/till/ledger", need: "stock" },
      { key: "count", label: "Stock count", icon: "check", to: "/till/count" },
      { key: "labels", label: "Barcode labels", icon: "barcode", to: "/till/labels", need: "stock" },
      { key: "po", label: "Purchase orders", icon: "receive", to: "/till/purchase-orders", need: "stock" },
      { key: "rtv", label: "Return to supplier", icon: "return", to: "/till/supplier-returns", need: "stock" },
    ],
  },
  {
    label: "Parties",
    items: [
      { key: "customers", label: "Customers", icon: "user", to: "/till/customers" },
      { key: "suppliers", label: "Suppliers", icon: "truck", to: "/till/suppliers", need: "stock" },
      { key: "salespeople", label: "Salespeople", icon: "store", to: "/till/salespeople", need: "reports" },
    ],
  },
  {
    label: "Money",
    items: [
      { key: "expenses", label: "Expenses", icon: "wallet", to: "/till/expenses" },
      { key: "closing", label: "Day closing", icon: "lock", to: "/till/closing" },
      { key: "reports", label: "Reports", icon: "chart", to: "/till/reports", need: "reports" },
      { key: "fbr", label: "FBR", icon: "percent", to: "/till/fbr", need: "manage" },
      { key: "logins", label: "Shop logins", icon: "lock", to: "/till/logins", need: "manage" },
    ],
  },
];

/** Tiles on the dashboard; `need` works as in the menu. */
export const QUICK_ACTIONS = [
  { key: "sale", title: "New sale", hint: "Scan & bill", icon: "cart", tint: "bg-tint-amber", chip: "bg-gradient-to-br from-signal-bright to-signal", to: "/till/sale" },
  { key: "sales", title: "Shop sales", hint: "Today's bills", icon: "ledger", tint: "bg-tint-sky", chip: "bg-[#2B6CB0]", to: "/till/sales" },
  { key: "stock", title: "Shop stock", hint: "Check an article", icon: "box", tint: "bg-tint-mint", chip: "bg-[#1F9D6B]", to: "/till/stock" },
  { key: "receive", title: "Receive / GRN", hint: "Stock in", icon: "receive", tint: "bg-tint-violet", chip: "bg-[#6B4FC8]", to: "/till/receive", need: "stock" },
  { key: "expenses", title: "Add expense", hint: "Cash out", icon: "wallet", tint: "bg-tint-rose", chip: "bg-[#C2415B]", to: "/till/expenses" },
  { key: "closing", title: "Day closing", hint: "Count & close", icon: "lock", tint: "bg-tint-sand", chip: "bg-gradient-to-br from-signal-bright to-signal", to: "/till/closing" },
];

/** Can this login open a menu item? `can` comes from pos_my_access. */
export const allowed = (item, can) => !item.need || !!can?.manage || !!can?.[item.need];
