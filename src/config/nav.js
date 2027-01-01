/**
 * The POS menu, grouped like Nimbus. Every item names the right that opens it
 * (see Security → Group rights); a login sees only what its group allows.
 * Add a screen by adding a route in App.jsx and an item here.
 */
export const NAV_GROUPS = [
  {
    label: "Dashboard",
    icon: "home",
    items: [{ key: "home", label: "Dashboard", icon: "home", to: "/till", right: "dashboard.view" }],
  },
  {
    label: "Sale",
    icon: "cart",
    items: [
      { key: "sale", label: "New sale", icon: "cart", to: "/till/sale", right: "sale.view" },
      { key: "sales", label: "Shop sales", icon: "ledger", to: "/till/sales", right: "sales.view" },
      { key: "closing", label: "Day closing", icon: "lock", to: "/till/closing", right: "closing.view" },
      { key: "expenses", label: "Expenses", icon: "wallet", to: "/till/expenses", right: "expenses.view" },
    ],
  },
  {
    label: "Inventory",
    icon: "box",
    items: [
      { key: "stock", label: "Shop stock", icon: "box", to: "/till/stock", right: "stock.view" },
      { key: "count", label: "Stock count", icon: "check", to: "/till/count", right: "count.view" },
      { key: "ledger", label: "Stock ledger", icon: "grid", to: "/till/ledger", right: "ledger.view" },
      { key: "transfers", label: "Transfers", icon: "truck", to: "/till/transfers", right: "transfers.view" },
      { key: "send", label: "Send to shop", icon: "send", to: "/till/send", right: "send.view" },
    ],
  },
  {
    label: "Items",
    icon: "tag",
    items: [
      { key: "products", label: "Products", icon: "tag", to: "/till/products", right: "products.view" },
      { key: "labels", label: "Barcode labels", icon: "barcode", to: "/till/labels", right: "labels.view" },
      { key: "prices", label: "Change prices", icon: "coins", to: "/till/prices", right: ["price.retail", "price.cost"] },
      { key: "attributes", label: "Item attributes", icon: "grid", to: "/till/attributes", right: "attributes.update" },
    ],
  },
  {
    label: "Purchase",
    icon: "receive",
    items: [
      { key: "receive", label: "Receive / GRN", icon: "receive", to: "/till/receive", right: "receive.view" },
      // Head Office admins only: "dispatch.admin" is not in the rights list, so only admin groups have it.
      { key: "dispatch", label: "Head Office dispatch", icon: "truck", to: "/till/dispatch", right: "dispatch.admin" },
      { key: "po", label: "Purchase orders", icon: "ledger", to: "/till/purchase-orders", right: "po.view" },
      { key: "rtv", label: "Return to supplier", icon: "return", to: "/till/supplier-returns", right: "rtv.view" },
    ],
  },
  {
    label: "Parties",
    icon: "user",
    items: [
      { key: "customers", label: "Customers", icon: "user", to: "/till/customers", right: "customers.view" },
      { key: "suppliers", label: "Suppliers", icon: "truck", to: "/till/suppliers", right: "suppliers.view" },
      { key: "salespeople", label: "Salespeople", icon: "store", to: "/till/salespeople", right: "salespeople.view" },
    ],
  },
  {
    label: "Reports",
    icon: "chart",
    items: [
      { key: "reports", label: "Reports", icon: "chart", to: "/till/reports", right: "reports.view" },
      { key: "fbr", label: "FBR", icon: "percent", to: "/till/fbr", right: "fbr.view" },
    ],
  },
  {
    label: "Configuration",
    icon: "grid",
    items: [
      { key: "config", label: "System configuration", icon: "grid", to: "/till/config", right: "config.view" },
      { key: "stores", label: "Store definition", icon: "store", to: "/till/stores", right: "stores.view" },
      { key: "l-department", label: "Departments", icon: "tag", to: "/till/lists/department", right: "masters.view" },
      { key: "l-city", label: "Cities", icon: "store", to: "/till/lists/city", right: "masters.view" },
      { key: "l-city_area", label: "City areas", icon: "store", to: "/till/lists/city_area", right: "masters.view" },
      { key: "l-expense_category", label: "Expense categories", icon: "wallet", to: "/till/lists/expense_category", right: "masters.view" },
      { key: "l-income_category", label: "Income categories", icon: "coins", to: "/till/lists/income_category", right: "masters.view" },
      { key: "l-wallet_card", label: "Wallet / Card", icon: "wallet", to: "/till/lists/wallet_card", right: "masters.view" },
      { key: "l-size", label: "Item sizes", icon: "tag", to: "/till/lists/size", right: "masters.view" },
      { key: "l-customer_type", label: "Customer types", icon: "user", to: "/till/lists/customer_type", right: "masters.view" },
      { key: "l-employee_type", label: "Employee types", icon: "user", to: "/till/lists/employee_type", right: "masters.view" },
      { key: "registers", label: "Sales registers", icon: "cart", to: "/till/registers", right: "registers.view" },
      { key: "employees", label: "Store employees", icon: "user", to: "/till/employees", right: "employees.view" },
      { key: "loyalty", label: "Loyalty club", icon: "percent", to: "/till/loyalty", right: "loyalty.update" },
    ],
  },
  {
    label: "Utilities",
    icon: "refresh",
    items: [
      { key: "receipt", label: "Receipt designer", icon: "print", to: "/till/receipt-designer", right: "receipt.update" },
      { key: "items-update", label: "Update items information", icon: "edit", to: "/till/items-update", right: "items.bulk_update" },
      { key: "customer-loader", label: "Customer loader", icon: "user", to: "/till/customer-loader", right: "customers.import" },
      { key: "maintenance", label: "System maintenance", icon: "check", to: "/till/maintenance", right: "maintenance.view" },
      { key: "item-delete", label: "Item deletion utility", icon: "trash", to: "/till/item-deletion", right: "items.delete" },
    ],
  },
  {
    label: "Security",
    icon: "lock",
    items: [
      { key: "groups", label: "Security groups", icon: "user", to: "/till/security/groups", right: "groups.view" },
      { key: "rights", label: "Group rights", icon: "check", to: "/till/security/rights", right: "rights.view" },
      { key: "users", label: "Security users", icon: "lock", to: "/till/security/users", right: "users.view" },
      { key: "dept-link", label: "Link departments to group", icon: "tag", to: "/till/security/departments", right: "departments.view" },
      { key: "dept-block", label: "Block departments at store", icon: "store", to: "/till/security/blocked", right: "departments.view" },
      { key: "password", label: "Change password", icon: "lock", to: "/till/security/password", right: "password.update" },
    ],
  },
  {
    label: "Help",
    icon: "chat",
    items: [
      { key: "feedback", label: "Help & feedback", icon: "chat", to: "/till/feedback" },
      { key: "settings", label: "Settings", icon: "grid", to: "/till/settings" },
    ],
  },
];

/** Tiles on the dashboard; `right` works as in the menu. */
export const QUICK_ACTIONS = [
  { key: "sale", title: "New sale", hint: "Scan & bill", icon: "cart", tint: "bg-tint-amber", chip: "bg-gradient-to-br from-signal-bright to-signal", to: "/till/sale", right: "sale.view" },
  { key: "sales", title: "Shop sales", hint: "Today's bills", icon: "ledger", tint: "bg-tint-sky", chip: "bg-[#2B6CB0]", to: "/till/sales", right: "sales.view" },
  { key: "stock", title: "Shop stock", hint: "Check an article", icon: "box", tint: "bg-tint-mint", chip: "bg-[#1F9D6B]", to: "/till/stock", right: "stock.view" },
  { key: "receive", title: "Receive / GRN", hint: "Stock in", icon: "receive", tint: "bg-tint-violet", chip: "bg-[#6B4FC8]", to: "/till/receive", right: "receive.view" },
  { key: "expenses", title: "Add expense", hint: "Cash out", icon: "wallet", tint: "bg-tint-rose", chip: "bg-[#C2415B]", to: "/till/expenses", right: "expenses.save" },
  { key: "closing", title: "Day closing", hint: "Count & close", icon: "lock", tint: "bg-tint-sand", chip: "bg-gradient-to-br from-signal-bright to-signal", to: "/till/closing", right: "closing.view" },
];

/** Can this login open a menu item? `has(key)` comes from the app context. */
export const allowed = (item, has) => {
  if (!item.right) return true;
  return Array.isArray(item.right) ? item.right.some((r) => has(r)) : has(item.right);
};

/** Every screen path and the item that guards it (for typing an address directly). */
export const GUARDED = NAV_GROUPS.flatMap((g) => g.items).filter((i) => i.right);
