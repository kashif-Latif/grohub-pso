/**
 * The POS menu and the home quick actions, in one place. Every screen here is
 * built; add a new one by adding a route in App.jsx and an item here.
 * `admin: true` items are hidden from cashiers (shown only to super admins),
 * so the cashier gets a minimal, focused till.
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
      { key: "receive", label: "Receive / GRN", icon: "receive", to: "/till/receive", admin: true },
      { key: "send", label: "Send to shop", icon: "send", to: "/till/send", admin: true },
      { key: "transfers", label: "Transfers", icon: "truck", to: "/till/transfers", admin: true },
      { key: "products", label: "Products", icon: "tag", to: "/till/products", admin: true },
      { key: "ledger", label: "Stock ledger", icon: "grid", to: "/till/ledger", admin: true },
      { key: "count", label: "Stock count", icon: "check", to: "/till/count" },
      { key: "po", label: "Purchase orders", icon: "receive", to: "/till/purchase-orders", admin: true },
      { key: "rtv", label: "Return to supplier", icon: "return", to: "/till/supplier-returns", admin: true },
    ],
  },
  {
    label: "Parties",
    items: [
      { key: "customers", label: "Customers", icon: "user", to: "/till/customers" },
      { key: "suppliers", label: "Suppliers", icon: "truck", to: "/till/suppliers", admin: true },
      { key: "salespeople", label: "Salespeople", icon: "store", to: "/till/salespeople", admin: true },
    ],
  },
  {
    label: "Money",
    items: [
      { key: "expenses", label: "Expenses", icon: "wallet", to: "/till/expenses" },
      { key: "closing", label: "Day closing", icon: "lock", to: "/till/closing" },
      { key: "reports", label: "Reports", icon: "chart", to: "/till/reports", admin: true },
      { key: "fbr", label: "FBR", icon: "percent", to: "/till/fbr", admin: true },
      { key: "logins", label: "Shop logins", icon: "lock", to: "/till/logins", admin: true },
    ],
  },
];

/** Tiles on the dashboard. `admin: true` tiles are hidden from cashiers. */
export const QUICK_ACTIONS = [
  { key: "sale", title: "New sale", hint: "Scan & bill", icon: "cart", tint: "bg-tint-amber", chip: "bg-gradient-to-br from-signal-bright to-signal", to: "/till/sale" },
  { key: "sales", title: "Shop sales", hint: "Today's bills", icon: "ledger", tint: "bg-tint-sky", chip: "bg-[#2B6CB0]", to: "/till/sales" },
  { key: "stock", title: "Shop stock", hint: "Check an article", icon: "box", tint: "bg-tint-mint", chip: "bg-[#1F9D6B]", to: "/till/stock" },
  { key: "receive", title: "Receive / GRN", hint: "Stock in", icon: "receive", tint: "bg-tint-violet", chip: "bg-[#6B4FC8]", to: "/till/receive", admin: true },
  { key: "expenses", title: "Add expense", hint: "Cash out", icon: "wallet", tint: "bg-tint-rose", chip: "bg-[#C2415B]", to: "/till/expenses" },
  { key: "closing", title: "Day closing", hint: "Count & close", icon: "lock", tint: "bg-tint-sand", chip: "bg-gradient-to-br from-signal-bright to-signal", to: "/till/closing" },
];
