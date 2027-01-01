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
    label: "Configurations",
    icon: "grid",
    items: [
      { key: "config", label: "System configuration", icon: "grid", to: "/till/config", right: "config.view" },
      { key: "stores", label: "Store definition", icon: "store", to: "/till/stores", right: "stores.view" },
      { key: "l-employee_type", label: "Employee types", icon: "user", to: "/till/lists/employee_type", right: "masters.view" },
      { key: "registers", label: "Sales registers", icon: "cart", to: "/till/registers", right: "registers.view" },
      { key: "employees", label: "Store employees", icon: "user", to: "/till/employees", right: "employees.view" },
      { key: "l-department", label: "Departments", icon: "tag", to: "/till/lists/department", right: "masters.view" },
      { key: "l-city", label: "Cities", icon: "store", to: "/till/lists/city", right: "masters.view" },
      { key: "l-city_area", label: "City areas", icon: "store", to: "/till/lists/city_area", right: "masters.view" },
      { key: "l-wallet_card", label: "Wallet / Card", icon: "wallet", to: "/till/lists/wallet_card", right: "masters.view" },
      { key: "loyalty", label: "Loyalty club", icon: "percent", to: "/till/loyalty", right: "loyalty.update" },
      { key: "l-expense_category", label: "Expense categories", icon: "wallet", to: "/till/lists/expense_category", right: "masters.view" },
      { key: "l-income_category", label: "Income categories", icon: "coins", to: "/till/lists/income_category", right: "masters.view" },
    ],
  },
  {
    label: "Items",
    icon: "tag",
    items: [
      { key: "products", label: "Item definition", icon: "tag", to: "/till/products", right: "products.view" },
      { key: "items-update", label: "Update items information", icon: "edit", to: "/till/items-update", right: "items.bulk_update" },
      { key: "labels", label: "Item barcode printing", icon: "barcode", to: "/till/labels", right: "labels.view" },
      { key: "prices", label: "Item pricing", icon: "coins", to: "/till/prices", right: ["price.retail", "price.cost"] },
      { key: "l-size", label: "Item sizes", icon: "tag", to: "/till/lists/size", right: "masters.view" },
      { key: "attributes", label: "Item attributes", icon: "grid", to: "/till/attributes", right: "attributes.update" },
    ],
  },
  {
    label: "Purchase",
    icon: "receive",
    items: [
      { key: "po", label: "Purchase order", icon: "ledger", to: "/till/purchase-orders", right: "po.view" },
      { key: "receive", label: "GRN (goods receipt note)", icon: "receive", to: "/till/receive", right: "receive.view" },
      // Head Office admins only: "dispatch.admin" is not in the rights list, so only admin groups have it.
      { key: "dispatch", label: "Head Office dispatch", icon: "truck", to: "/till/dispatch", right: "dispatch.admin" },
      { key: "rtv", label: "RTV (return to vendor)", icon: "return", to: "/till/supplier-returns", right: "rtv.view" },
    ],
  },
  {
    label: "Sale",
    icon: "cart",
    items: [
      { key: "sale", label: "Sale and return", icon: "cart", to: "/till/sale", right: "sale.view" },
      { key: "sales", label: "Shop sales", icon: "ledger", to: "/till/sales", right: "sales.view" },
      { key: "closing", label: "End of day", icon: "lock", to: "/till/closing", right: "closing.view" },
      { key: "expenses", label: "Expenses", icon: "wallet", to: "/till/expenses", right: "expenses.view" },
    ],
  },
  {
    label: "Inventory MGMT",
    icon: "box",
    items: [
      { key: "stock", label: "Shop stock", icon: "box", to: "/till/stock", right: "stock.view" },
      { key: "count", label: "Stock count", icon: "check", to: "/till/count", right: "count.view" },
      { key: "transfers", label: "STR (stock transfer)", icon: "truck", to: "/till/transfers", right: "transfers.view" },
      { key: "send", label: "Send to shop", icon: "send", to: "/till/send", right: "send.view" },
      { key: "ledger", label: "Stock ledger", icon: "grid", to: "/till/ledger", right: "ledger.view" },
    ],
  },
  {
    label: "Parties",
    icon: "user",
    items: [
      { key: "customers", label: "Customers", icon: "user", to: "/till/customers", right: "customers.view" },
      { key: "l-customer_type", label: "Customer types", icon: "user", to: "/till/lists/customer_type", right: "masters.view" },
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
    label: "Utilities",
    icon: "refresh",
    items: [
      { key: "receipt", label: "Receipt template designer", icon: "print", to: "/till/receipt-designer", right: "receipt.update" },
      { key: "customer-loader", label: "Customer loader", icon: "user", to: "/till/customer-loader", right: "customers.import" },
      { key: "maintenance", label: "System maintenance", icon: "check", to: "/till/maintenance", right: "maintenance.view" },
      { key: "item-delete", label: "Item deletion utility", icon: "trash", to: "/till/item-deletion", right: "items.delete" },
    ],
  },
  {
    label: "Security",
    icon: "lock",
    items: [
      { key: "groups", label: "Security group", icon: "user", to: "/till/security/groups", right: "groups.view" },
      { key: "dept-link", label: "Link departments to group", icon: "tag", to: "/till/security/departments", right: "departments.view" },
      { key: "dept-block", label: "Block departments at store", icon: "store", to: "/till/security/blocked", right: "departments.view" },
      { key: "users", label: "Security users", icon: "lock", to: "/till/security/users", right: "users.view" },
      { key: "rights", label: "Group rights", icon: "check", to: "/till/security/rights", right: "rights.view" },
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
  // Same tiles as the Nimbus dashboard, in the same order.
  { key: "products", title: "Item definition", hint: "Add or edit items", icon: "tag", chip: "from-[#f59e0b] to-[#d97706]", to: "/till/products", right: "products.view" },
  { key: "receive", title: "GRN", hint: "Stock in", icon: "receive", chip: "from-[#8b5cf6] to-[#6d28d9]", to: "/till/receive", right: "receive.view" },
  { key: "sale", title: "Sale & return", hint: "Scan & bill", icon: "cart", chip: "from-signal-bright to-signal", to: "/till/sale", right: "sale.view" },
  { key: "closing", title: "End of day", hint: "Count & close", icon: "lock", chip: "from-[#0ea5e9] to-[#0369a1]", to: "/till/closing", right: "closing.view" },
  { key: "expenses", title: "Expenses", hint: "Cash out / misc income", icon: "wallet", chip: "from-[#f43f5e] to-[#be123c]", to: "/till/expenses", right: "expenses.view" },
  { key: "suppliers", title: "Supplier payment", hint: "Pay a supplier", icon: "truck", chip: "from-[#10b981] to-[#047857]", to: "/till/suppliers", right: "suppliers.view" },
  { key: "c01", title: "C-01 Report", hint: "Store sales", icon: "chart", chip: "from-[#3b82f6] to-[#1d4ed8]", to: "/till/reports?code=c01_receipts", right: "reports.view" },
  { key: "d01", title: "D-01 Report", hint: "Inventory snapshot", icon: "box", chip: "from-[#14b8a6] to-[#0f766e]", to: "/till/reports?code=d01_inventory", right: "reports.view" },
  { key: "a06", title: "A-06 Report", hint: "Receivable & payable", icon: "coins", chip: "from-[#a855f7] to-[#7e22ce]", to: "/till/reports?code=a06_parties", right: "reports.view" },
  { key: "stock", title: "Shop stock", hint: "Check an article", icon: "box", chip: "from-[#22c55e] to-[#15803d]", to: "/till/stock", right: "stock.view" },
];

/** Can this login open a menu item? `has(key)` comes from the app context. */
export const allowed = (item, has) => {
  if (!item.right) return true;
  return Array.isArray(item.right) ? item.right.some((r) => has(r)) : has(item.right);
};

/** Every screen path and the item that guards it (for typing an address directly). */
export const GUARDED = NAV_GROUPS.flatMap((g) => g.items).filter((i) => i.right);
