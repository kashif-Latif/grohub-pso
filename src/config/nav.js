/**
 * The POS menu and the quick actions on the home screen, in one place.
 *
 * `ready: false` means the screen is not built yet: it shows a "Soon" tag and
 * cannot be opened. When a screen ships, add its route in App.jsx and set
 * `ready: true` here. Nothing else needs to change.
 */
export const NAV_GROUPS = [
  {
    label: "Till",
    items: [
      { key: "home", label: "Home", icon: "home", to: "/till", ready: true },
      { key: "sale", label: "New sale", icon: "cart", to: "/till/sale", ready: false },
      { key: "returns", label: "Returns", icon: "return", to: "/till/returns", ready: false },
    ],
  },
  {
    label: "Money",
    items: [
      { key: "expenses", label: "Expenses", icon: "wallet", to: "/till/expenses", ready: false },
      { key: "closing", label: "Day closing", icon: "lock", to: "/till/closing", ready: false },
    ],
  },
  {
    label: "Stock",
    items: [
      { key: "stock", label: "Shop stock", icon: "box", to: "/till/stock", ready: false },
      { key: "receive", label: "Receive stock", icon: "receive", to: "/till/receive", ready: false },
    ],
  },
  {
    label: "Reports",
    items: [{ key: "reports", label: "Sales reports", icon: "chart", to: "/till/reports", ready: false }],
  },
];

/** Tiles on the home screen. `tint` is a colour from tailwind.config.js. */
export const QUICK_ACTIONS = [
  { key: "sale", title: "New sale", hint: "Scan and bill", icon: "cart", tint: "bg-tint-mint", chip: "bg-[#1F9D6B]", to: "/till/sale", ready: false },
  { key: "returns", title: "Return", hint: "Refund or exchange", icon: "return", tint: "bg-tint-rose", chip: "bg-[#C2415B]", to: "/till/returns", ready: false },
  { key: "expenses", title: "Add expense", hint: "Cash out of the till", icon: "wallet", tint: "bg-tint-amber", chip: "bg-[#C77F12]", to: "/till/expenses", ready: false },
  { key: "stock", title: "Shop stock", hint: "Check an article", icon: "box", tint: "bg-tint-sky", chip: "bg-[#2B6CB0]", to: "/till/stock", ready: false },
  { key: "receive", title: "Receive stock", hint: "From Head Office", icon: "receive", tint: "bg-tint-violet", chip: "bg-[#6B4FC8]", to: "/till/receive", ready: false },
  { key: "closing", title: "Day closing", hint: "Count and close", icon: "lock", tint: "bg-tint-sand", chip: "bg-signal", to: "/till/closing", ready: false },
];
