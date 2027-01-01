import { useMemo, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import { Card, PageHead, Empty, ErrorNote, Stat, Pill } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, num, today, timeOf } from "../lib/format";

// Used only if the lists in Configuration > Lists can't be loaded.
const FALLBACK = {
  expense: ["Rent", "Utilities", "Tea / food", "Transport", "Salary", "Repair", "Packing", "Misc"],
  income: ["Misc income", "Scrap / carton sale", "Other income"],
};

/**
 * Money in and out of the drawer that is not a sale:
 *  - Expense: what it was for (category list), the employee who entered it, amount, note.
 *  - Misc income: category, the employee, and the person the money came from / went to.
 * Cash paid to suppliers on GRNs shows here too (from Receive / GRN), so the day's cash out is in one place.
 * Day closing: expenses and supplier cash come out of the drawer, misc income goes in.
 */
export default function Expenses() {
  const { shop, has, user } = useApp();
  const toast = useToast();
  const [date, setDate] = useState(today());
  const q = useAsync(() => pos.expensesOfDay(shop.branch_id, date), [shop.branch_id, date]);
  const out = useAsync(() => pos.dayCashOut(shop.branch_id, date).catch(() => []), [shop.branch_id, date]);
  const cats = useAsync(async () => {
    const [e, i] = await Promise.all([pos.mastersList("expense_category").catch(() => []), pos.mastersList("income_category").catch(() => [])]);
    const names = (l) => (l || []).filter((m) => m.active !== false).map((m) => m.name);
    return { expense: names(e).length ? names(e) : FALLBACK.expense, income: names(i).length ? names(i) : FALLBACK.income };
  }, []);
  const people = useAsync(async () => {
    const [emps, sps] = await Promise.all([pos.employeesList(shop.branch_id).catch(() => []), pos.salespeople(shop.branch_id).catch(() => [])]);
    return [...new Set([...(emps || []), ...(sps || [])].filter((p) => p.active !== false).map((p) => p.name).filter(Boolean))].sort();
  }, [shop.branch_id]);

  const rows = q.data || [];
  const live = rows.filter((r) => !r.voided_at);
  const spent = live.filter((r) => (r.kind || "expense") === "expense").reduce((t, r) => t + num(r.amount), 0);
  const income = live.filter((r) => r.kind === "income").reduce((t, r) => t + num(r.amount), 0);
  const supplierCash = (out.data || []).reduce((t, r) => t + num(r.amount), 0);
  const isToday = date === today();

  const [kind, setKind] = useState("expense");
  const [category, setCategory] = useState("");
  const [employee, setEmployee] = useState(() => { try { return localStorage.getItem("grohub-pos-expense-employee") || ""; } catch { return ""; } });
  const [person, setPerson] = useState("");
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useMemo(() => (cats.data || FALLBACK)[kind] || [], [cats.data, kind]);

  async function add() {
    if (!category) return toast({ type: "error", text: "Choose the category" });
    if (!employee.trim()) return toast({ type: "error", text: "Write the name of the employee entering it" });
    if (kind === "income" && !person.trim()) return toast({ type: "error", text: "Write the name of the person the money came from or went to" });
    if (num(amount) <= 0) return toast({ type: "error", text: "Enter the amount" });
    setBusy(true);
    try {
      await pos.addExpense(shop.branch_id, category, num(amount), desc.trim() || null, { kind, employee: employee.trim(), person: kind === "income" ? person.trim() : null });
      try { localStorage.setItem("grohub-pos-expense-employee", employee.trim()); } catch { /* ignore */ }
      toast({ type: "ok", text: `${kind === "income" ? "Misc income" : "Expense"} of ${rs(amount)} added` });
      setCategory(""); setAmount(""); setDesc(""); setPerson("");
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
      toast({ type: "ok", text: "Entry removed" });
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

      <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_1fr]">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Stat label={isToday ? "Spent today" : "Spent that day"} value={rs(spent + supplierCash)} sub={supplierCash ? `incl. suppliers ${rs(supplierCash)}` : undefined} icon="wallet" tone="signal" />
            <Stat label="Misc income" value={rs(income)} icon="coins" tone="plain" />
          </div>
          {isToday ? (
            <Card className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5">
                {[["expense", "Expense"], ["income", "Misc income"]].map(([k, l]) => (
                  <button key={k} type="button" onClick={() => { setKind(k); setCategory(""); }} aria-pressed={kind === k}
                    className={`h-11 rounded-control text-sm font-semibold ${kind === k ? "bg-ink text-snow" : "border border-line bg-white text-ink hover:bg-paper"}`}>{l}</button>
                ))}
              </div>
              <div>
                <label className="label" htmlFor="exp-cat">Category</label>
                <select id="exp-cat" className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="">Choose…</option>
                  {list.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                {has("masters.view") && <p className="mt-1 text-xs text-mist">Change this list in Configuration → Lists → {kind === "income" ? "Income categories" : "Expense categories"}.</p>}
              </div>
              <div>
                <label className="label" htmlFor="exp-emp">Employee entering it</label>
                <input id="exp-emp" className="field" list="exp-people" value={employee} onChange={(e) => setEmployee(e.target.value)} placeholder="Employee name" />
                <datalist id="exp-people">{(people.data || []).map((n) => <option key={n} value={n} />)}</datalist>
              </div>
              {kind === "income" && (
                <div>
                  <label className="label" htmlFor="exp-person">Money came from / given to (person)</label>
                  <input id="exp-person" className="field" value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Name of the person" />
                </div>
              )}
              <div>
                <label className="label" htmlFor="exp-amt">Amount (Rs)</label>
                <input id="exp-amt" className="field" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" />
              </div>
              <div>
                <label className="label" htmlFor="exp-note">Note (optional)</label>
                <input id="exp-note" className="field" value={desc} onChange={(e) => setDesc(e.target.value)} />
              </div>
              <button onClick={add} disabled={busy || !has("expenses.save")} className="btn-primary focus-ring w-full">
                {busy ? "Adding…" : kind === "income" ? "Add misc income" : "Add expense"}
              </button>
              <p className="text-xs text-mist">{kind === "income" ? "Misc income is added to the drawer cash in Day closing." : "Expenses come out of the drawer cash in Day closing."}</p>
            </Card>
          ) : (
            <Card>
              <p className="text-sm text-mist">Entries can only be added for today. Switch the date to today to add one.</p>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {q.error ? (
            <ErrorNote error={q.error} onRetry={q.reload} />
          ) : q.loading ? (
            <Skeleton className="h-64" />
          ) : rows.length === 0 && !(out.data || []).length ? (
            <Card>
              <Empty icon="wallet" title="Nothing recorded" hint="No expenses, misc income or supplier cash on this day." />
            </Card>
          ) : (
            <Card className="!p-0">
              <ul className="divide-y divide-line">
                {rows.map((r) => {
                  const inc = r.kind === "income";
                  return (
                    <li key={r.id} className={`flex items-center gap-3 px-4 py-3 ${r.voided_at ? "opacity-50" : ""}`}>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-semibold text-ink">
                          {r.category} {inc && <Pill tone="ok">Misc income</Pill>} {r.voided_at && <span className="text-xs font-normal text-danger">(removed)</span>}
                        </p>
                        <p className="truncate text-xs text-mist">
                          {[r.employee_name && `by ${r.employee_name}`, inc && r.person && `${r.person}`, r.description, r.created_name, timeOf(r.created_at)].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <span className={`shrink-0 text-base font-bold tnum ${r.voided_at ? "text-mist line-through" : inc ? "text-ok" : "text-ink"}`}>{inc ? "+" : ""}{rs(r.amount)}</span>
                      {!r.voided_at && isToday && has("expenses.delete") && (
                        <button onClick={() => voidIt(r)} className="text-mist hover:text-danger" aria-label="Remove">
                          <Icon name="trash" className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  );
                })}
                {(out.data || []).map((r) => (
                  <li key={`s${r.id}`} className="flex items-center gap-3 bg-paper/50 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-semibold text-ink">Supplier cash · {r.supplier} <Pill tone="plain">from GRN</Pill></p>
                      <p className="truncate text-xs text-mist">{[r.ref, r.note, r.by, timeOf(r.at)].filter(Boolean).join(" · ")}</p>
                    </div>
                    <span className="shrink-0 text-base font-bold tnum text-ink">{rs(r.amount)}</span>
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
