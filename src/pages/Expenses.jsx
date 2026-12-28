import { useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import { Card, PageHead, Empty, ErrorNote, Stat } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, num, today, timeOf } from "../lib/format";

const COMMON = ["Rent", "Utilities", "Tea / food", "Transport", "Salary", "Repair", "Packing", "Misc"];

export default function Expenses() {
  const { shop, has } = useApp();
  const toast = useToast();
  const [date, setDate] = useState(today());
  const q = useAsync(() => pos.expensesOfDay(shop.branch_id, date), [shop.branch_id, date]);
  const rows = q.data || [];
  const live = rows.filter((r) => !r.voided_at);
  const total = live.reduce((t, r) => t + num(r.amount), 0);
  const isToday = date === today();

  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!category.trim()) return toast({ type: "error", text: "Choose what the money was for" });
    if (num(amount) <= 0) return toast({ type: "error", text: "Enter the amount" });
    setBusy(true);
    try {
      await pos.addExpense(shop.branch_id, category.trim(), num(amount), desc.trim() || null);
      toast({ type: "ok", text: `Expense of ${rs(amount)} added` });
      setCategory("");
      setAmount("");
      setDesc("");
      q.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  async function voidIt(r) {
    try {
      await pos.voidExpense(r.id);
      toast({ type: "ok", text: "Expense removed" });
      q.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  return (
    <>
      <PageHead title="Expenses" subtitle={shop.name}>
        <input type="date" className="field h-10 w-auto" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
      </PageHead>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_1fr]">
        <div className="space-y-4">
          <Stat label={isToday ? "Spent today" : "Spent that day"} value={rs(total)} icon="wallet" tone="signal" />
          {isToday ? (
            <Card className="space-y-3">
              <h3 className="text-md font-bold text-ink">Add expense</h3>
              <div>
                <label className="label">What for</label>
                <input className="field" list="exp-cats" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Tea / food" />
                <datalist id="exp-cats">
                  {COMMON.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="label">Amount (Rs)</label>
                <input className="field" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
              </div>
              <div>
                <label className="label">Note (optional)</label>
                <input className="field" value={desc} onChange={(e) => setDesc(e.target.value)} />
              </div>
              <button onClick={add} disabled={busy || !has("expenses.save")} className="btn-primary focus-ring w-full">
                {busy ? "Adding…" : "Add expense"}
              </button>
            </Card>
          ) : (
            <Card>
              <p className="text-sm text-mist">Expenses can only be added for today. Switch the date to today to add one.</p>
            </Card>
          )}
        </div>

        <div>
          {q.error ? (
            <ErrorNote error={q.error} onRetry={q.reload} />
          ) : q.loading ? (
            <Skeleton className="h-64" />
          ) : rows.length === 0 ? (
            <Card>
              <Empty icon="wallet" title="No expenses" hint="Nothing recorded on this day." />
            </Card>
          ) : (
            <Card className="!p-0">
              <ul className="divide-y divide-line">
                {rows.map((r) => (
                  <li key={r.id} className={`flex items-center gap-3 px-4 py-3 ${r.voided_at ? "opacity-50" : ""}`}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-semibold text-ink">
                        {r.category} {r.voided_at && <span className="text-xs font-normal text-danger">(removed)</span>}
                      </p>
                      <p className="truncate text-xs text-mist">
                        {r.description || "—"} · {r.created_name} · {timeOf(r.created_at)}
                      </p>
                    </div>
                    <span className={`shrink-0 text-base font-bold tnum ${r.voided_at ? "text-mist line-through" : "text-ink"}`}>{rs(r.amount)}</span>
                    {!r.voided_at && isToday && has("expenses.delete") && (
                      <button onClick={() => voidIt(r)} className="text-mist hover:text-danger">
                        <Icon name="trash" className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
