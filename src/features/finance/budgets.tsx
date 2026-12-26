"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { budgetCategories, type Budget, type BudgetCategory } from "@/lib/finance";
import { displayDate } from "@/lib/format";
import { displayRupees } from "@/lib/investments";
import type { BankPayment } from "@/lib/payments";
import { useFinanceSave } from "./use-finance-save";

const categories = Object.entries(budgetCategories) as [BudgetCategory, string][];
const selectClass = "h-8 min-w-0 rounded-lg border border-input bg-card px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50";
const monthFormat = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

export function BudgetsView({ month, budgets, payments }: { month: string; budgets: Budget[]; payments: BankPayment[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<BudgetCategory | null>(null);
  const [uncategorizedOnly, setUncategorizedOnly] = useState(false);
  const [maxRows, setMaxRows] = useState(25);
  const { save, clear, busy, error, notice } = useFinanceSave();
  const limits = new Map(budgets.map(({ category, limitMinor }) => [category, limitMinor]));
  const spending = new Map<BudgetCategory, number>();
  let uncategorized = 0;
  let spent = 0;
  for (const payment of payments) {
    spent += payment.amountMinor;
    if (payment.category) spending.set(payment.category, (spending.get(payment.category) ?? 0) + payment.amountMinor);
    else uncategorized += payment.amountMinor;
  }
  const totalLimit = budgets.reduce((sum, budget) => sum + budget.limitMinor, 0);
  const monthName = monthFormat.format(new Date(month + "-01T00:00:00Z"));
  const visible = uncategorizedOnly ? payments.filter(({ category }) => !category) : payments;

  function setLimit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const data = new FormData(event.currentTarget);
    void save("/api/budgets", "POST", { month, category: editing, limit: data.get("limit") }, "Budget saved.", () => setEditing(null));
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Budgets</h1>
          <p className="text-sm text-muted-foreground">Set limits and categorize imported payments for {monthName}.</p>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="budget-month">Month</Label>
          <Input id="budget-month" type="month" value={month} disabled={busy} onChange={(event) => {
            const next = event.currentTarget.value;
            if (next) router.push("/budgets?month=" + encodeURIComponent(next));
          }} />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Total limits", value: totalLimit },
          { label: "Imported spending", value: spent },
          { label: "Uncategorized spending", value: uncategorized },
        ].map(({ label, value }) => (
          <Card key={label} className="gap-2">
            <CardHeader><CardTitle className="text-sm">{label}</CardTitle></CardHeader>
            <CardContent><p className="break-words text-xl font-semibold tabular-nums">{displayRupees(value)}</p></CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader><CardTitle>Category limits</CardTitle></CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {categories.map(([category, label]) => {
            const limit = limits.get(category);
            const used = spending.get(category) ?? 0;
            const remaining = limit === undefined ? undefined : limit - used;
            return (
              <div key={category} className="grid gap-2 rounded-lg border px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">{label}</p>
                  <Button type="button" size="xs" variant="outline" aria-label={`Set limit for ${label}`} disabled={busy} onClick={() => { clear(); setEditing(category); }}>{limit === undefined ? "Set limit" : "Edit limit"}</Button>
                </div>
                <p className="text-xs text-muted-foreground">{displayRupees(used)} spent{limit === undefined ? "" : ` of ${displayRupees(limit)}`}</p>
                {remaining !== undefined && (
                  <>
                    <progress max={100} value={Math.min(100, used / (limit ?? 1) * 100)} aria-label={`${label} budget used`} className="h-2 w-full accent-primary" />
                    <p className={remaining < 0 ? "text-xs font-medium text-destructive" : "text-xs text-muted-foreground"}>{displayRupees(Math.abs(remaining))} {remaining < 0 ? "over budget" : "left"}</p>
                  </>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Payments for {monthName}</CardTitle>
          {payments.length > 0 && <Button type="button" size="sm" variant={uncategorizedOnly ? "secondary" : "outline"} aria-pressed={uncategorizedOnly} onClick={() => { setUncategorizedOnly(!uncategorizedOnly); setMaxRows(25); }}>Uncategorized only</Button>}
        </CardHeader>
        <CardContent className="grid gap-2">
          {error && !editing && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
          {visible.length > 0 ? (
            <ul aria-label="Payments to categorize" className="divide-y">
              {visible.slice(0, maxRows).map((payment) => (
                <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0 flex-1 basis-36">
                    <p className="break-words text-sm font-medium">{payment.description}</p>
                    <p className="text-xs text-muted-foreground">{displayDate(payment.date)} · {displayRupees(payment.amountMinor)}</p>
                  </div>
                  <select className={selectClass} aria-label={`Category for ${payment.description}`} value={payment.category ?? ""} disabled={busy}
                    onChange={(event) => void save("/api/payments/category", "PATCH", { id: payment.id, category: event.currentTarget.value || null }, "Payment category updated.")}>
                    <option value="">Uncategorized</option>
                    {categories.map(([category, label]) => <option key={category} value={category}>{label}</option>)}
                  </select>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">{payments.length ? "All payments for this month are categorized." : <>No payments for this month. <Link href="/payments" className="font-medium underline underline-offset-2">Open Payments</Link></>}</p>}
          {visible.length > maxRows && <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => setMaxRows(maxRows + 25)}>Show more payments</Button>}
        </CardContent>
      </Card>
      <Dialog open={editing !== null} onOpenChange={(show) => { if (!show && !busy) setEditing(null); }}>
        {editing && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{budgetCategories[editing]} budget</DialogTitle>
              <DialogDescription>Set the limit for {monthName}.</DialogDescription>
            </DialogHeader>
            <form method="post" onSubmit={setLimit} className="grid gap-3">
              <div className="grid gap-1">
                <Label htmlFor="budget-limit">Monthly limit (₹)</Label>
                <Input id="budget-limit" name="limit" inputMode="decimal" maxLength={15} required defaultValue={limits.has(editing) ? ((limits.get(editing) ?? 0) / 100).toFixed(2) : ""} />
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <DialogFooter>
                {limits.has(editing) && <Button type="button" variant="ghost" disabled={busy} onClick={() => void save("/api/budgets", "DELETE", { month, category: editing }, "Limit removed.", () => setEditing(null))}>Remove limit</Button>}
                <Button type="button" variant="outline" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" disabled={busy}>Save limit</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
