import PartyPage from "../components/PartyPage";
import * as pos from "../lib/pos";

const CFG = {
  title: "Customers",
  subtitle: "credit (udhaar) accounts",
  singular: "customer",
  plural: "customers",
  icon: "user",
  addLabel: "New customer",
  canAdd: "all",
  rights: { save: "customers.save", pay: "customers.receipt", opening: "customers.opening" },
  totalLabel: "Customers owe you",
  balanceLabel: "Owes the shop",
  owedTone: "text-danger",
  idKey: "customer_id",
  list: (branch) => pos.customers(branch, null, 2000),
  save: pos.saveCustomer,
  statement: pos.customerStatement,
  pay: pos.customerPayment,
  adjust: pos.customerAdjust,
  payTitle: "Receive a payment",
  payButton: "Save payment received",
  payRef: false,
  cashHint: "Cash received here is added to today's drawer cash in Day closing.",
  adjustHint: "Plus adds to what the customer owes, minus reduces it.",
  methods: [
    { key: "cash", label: "Cash" },
    { key: "card", label: "Card" },
    { key: "jazzcash", label: "JazzCash" },
    { key: "bank", label: "Bank transfer" },
  ],
  kinds: { opening: "Opening balance", sale: "Credit sale", return: "Return", payment: "Payment received", adjust: "Correction" },
  fields: [
    { key: "name", label: "Name" },
    { key: "phone", label: "Phone", numeric: true, placeholder: "03xx-xxxxxxx" },
    { key: "address", label: "Address (optional)" },
    { key: "credit_limit", label: "Credit limit (Rs, optional)", numeric: true, admin: true, hint: "Cashiers can't sell on credit past this." },
    { key: "opening_balance", label: "Opening balance (Rs)", numeric: true, admin: true, newOnly: true, hint: "What the customer already owes from before." },
    { key: "note", label: "Note (optional)" },
  ],
};

export default function Customers() {
  return <PartyPage cfg={CFG} />;
}
