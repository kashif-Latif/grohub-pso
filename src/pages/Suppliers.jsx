import PartyPage from "../components/PartyPage";
import * as pos from "../lib/pos";

const CFG = {
  title: "Suppliers",
  subtitle: "what the shop owes",
  singular: "supplier",
  plural: "suppliers",
  icon: "truck",
  addLabel: "New supplier",
  canAdd: "stock",
  rights: { save: "suppliers.save", pay: "suppliers.payment", opening: "suppliers.opening" },
  totalLabel: "You owe suppliers",
  balanceLabel: "Shop owes",
  owedTone: "text-ink",
  idKey: "supplier_id",
  list: (branch) => pos.suppliers(branch),
  save: pos.saveSupplier,
  statement: pos.supplierStatement,
  pay: pos.supplierPayment,
  adjust: pos.supplierAdjust,
  payTitle: "Pay the supplier",
  payButton: "Save payment",
  payRef: true,
  cashHint: "Cash paid from this shop's drawer is taken off today's drawer cash in Day closing.",
  adjustHint: "Plus adds to what the shop owes, minus reduces it.",
  methods: [
    { key: "bank", label: "Bank transfer" },
    { key: "cheque", label: "Cheque" },
    { key: "cash", label: "Cash (from drawer)" },
    { key: "jazzcash", label: "JazzCash" },
    { key: "card", label: "Card" },
  ],
  kinds: { opening: "Opening balance", grn: "Goods received", payment: "Payment", return: "Returned to supplier", adjust: "Correction" },
  fields: [
    { key: "name", label: "Supplier name" },
    { key: "phone", label: "Phone", numeric: true },
    { key: "address", label: "Address (optional)" },
    { key: "ntn", label: "NTN (optional)" },
    { key: "opening_balance", label: "Opening balance (Rs)", numeric: true, admin: true, newOnly: true, hint: "What the shop already owes this supplier." },
    { key: "note", label: "Note (optional)" },
  ],
};

export default function Suppliers() {
  return <PartyPage cfg={CFG} />;
}
