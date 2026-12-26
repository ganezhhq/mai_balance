"use client";

import { useWorkspaceFetch } from "@/features/workspaces/workspace-context";

import { ReceiptTextIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { BankAccount } from "@/lib/balance";
import { budgetCategories } from "@/lib/finance";
import { displayAmount, displayDate } from "@/lib/format";
import type { BankPayment } from "@/lib/payments";
import { StatementInbox } from "./statement-inbox";
import { StatementImport } from "./statement-import";

const monthFormat = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });

export function PaymentsView({ accounts, payments, mailEnabled, showMailSetup }: {
  accounts: BankAccount[];
  payments: BankPayment[];
  mailEnabled: boolean;
  showMailSetup: boolean;
}) {
  const workspaceFetch = useWorkspaceFetch();
  const router = useRouter();
  const cancelButton = useRef<HTMLButtonElement>(null);
  const [account, setAccount] = useState("all");
  const [month, setMonth] = useState("all");
  const [limit, setLimit] = useState(25);
  const [deleting, setDeleting] = useState<BankPayment | null>(null);
  const [pending, setPending] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busy = pending || refreshing;
  const active = accounts.filter((item) => !item.archived);
  const names = new Map(accounts.map(({ id, name }) => [id, name]));
  const accountsWithPayments = new Set(payments.map(({ accountId }) => accountId));
  const accountOptions = [{ value: "all", label: "All accounts" }, ...accounts
    .filter(({ id }) => accountsWithPayments.has(id))
    .map(({ id, name }) => ({ value: id, label: name }))];
  const monthOptions = [{ value: "all", label: "All months" }, ...[...new Set(payments.map(({ date }) => date.slice(0, 7)))]
    .map((value) => ({ value, label: monthFormat.format(new Date(value + "-01T00:00:00Z")) }))];
  const accountFilter = accountOptions.some(({ value }) => value === account) ? account : "all";
  const monthFilter = monthOptions.some(({ value }) => value === month) ? month : "all";
  const visible = payments.filter((payment) =>
    (accountFilter === "all" || payment.accountId === accountFilter) &&
    (monthFilter === "all" || payment.date.startsWith(monthFilter)),
  );
  const total = visible.reduce((sum, payment) => sum + payment.amountMinor, 0);

  async function remove() {
    if (!deleting || busy) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const response = await workspaceFetch("/api/payments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deleting.id }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? "Couldn’t remove the payment. Try again.");
        return;
      }
      setDeleting(null);
      setNotice("Payment removed.");
      refresh(() => router.refresh());
    } catch {
      setError("Couldn’t remove the payment. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Payments</h1>
          <p className="text-sm text-muted-foreground">Track expenses imported from your bank statements.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {payments.length > 0 && <Button variant="outline" nativeButton={false} render={<Link href={monthFilter === "all" ? "/budgets" : `/budgets?month=${monthFilter}`} />}>Categorize payments</Button>}
          {active.length > 0
            ? <StatementImport accounts={active} disabled={busy} />
            : <Button variant="outline" nativeButton={false} render={<Link href="/balance" />}>Manage bank accounts</Button>}
        </div>
      </div>

      {(mailEnabled || showMailSetup) && <StatementInbox accounts={active} enabled={mailEnabled} disabled={busy} />}

      {payments.length > 0 && (
        <Card className="gap-3 bg-[linear-gradient(125deg,var(--brand-soft),var(--card)_82%)] ring-brand/20">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm">Total payments</CardTitle>
            <div className="flex flex-wrap gap-2">
              <Select items={accountOptions} value={accountFilter} onValueChange={(value) => { setAccount(value ?? "all"); setLimit(25); }}>
                <SelectTrigger aria-label="Filter payments by account" className="max-w-40 bg-card"><SelectValue /></SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>{accountOptions.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
              </Select>
              <Select items={monthOptions} value={monthFilter} onValueChange={(value) => { setMonth(value ?? "all"); setLimit(25); }}>
                <SelectTrigger aria-label="Filter payments by month" className="bg-card"><SelectValue /></SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>{monthOptions.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">{displayAmount(total)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{visible.length} {visible.length === 1 ? "payment" : "payments"} in this view</p>
          </CardContent>
        </Card>
      )}

      <Card>
        {visible.length > 0 && <CardHeader><CardTitle>Payment history</CardTitle></CardHeader>}
        <CardContent>
          {visible.length ? (
            <>
              <Table aria-label="Payment history">
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Date</TableHead>
                    <TableHead scope="col">Description</TableHead>
                    <TableHead scope="col" className="text-right">Amount</TableHead>
                    <TableHead scope="col" className="w-10"><span className="sr-only">Actions</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.slice(0, limit).map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell><time dateTime={payment.date}>{displayDate(payment.date)}</time></TableCell>
                      <TableCell className="max-w-72 whitespace-normal">
                        <p className="break-words font-medium">{payment.description}</p>
                        <p className="text-xs text-muted-foreground">{names.get(payment.accountId) ?? "Bank account"}{payment.category && ` · ${budgetCategories[payment.category]}`}</p>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{displayAmount(payment.amountMinor)}</TableCell>
                      <TableCell className="text-right">
                        <Button type="button" variant="ghost" size="icon-sm" title="Remove payment" aria-label={"Remove " + payment.description} aria-haspopup="dialog" className="text-muted-foreground hover:text-destructive" disabled={busy} onClick={() => { setError(""); setDeleting(payment); }}>
                          <Trash2Icon aria-hidden="true" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {visible.length > limit && (
                <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setLimit(limit + 25)}>Show more payments</Button>
              )}
            </>
          ) : (
            <div className="grid justify-items-center gap-2 px-4 py-8 text-center">
              <ReceiptTextIcon aria-hidden="true" className="size-5 text-brand" />
              <p className="font-medium">{payments.length ? "No payments match these filters" : "No payments imported yet"}</p>
              {!payments.length && <CardDescription>{active.length ? "Import a bank PDF to review its outgoing payments." : "Add an active bank account before importing a statement."}</CardDescription>}
            </div>
          )}
        </CardContent>
      </Card>

      <p role="status" className="sr-only">{notice}</p>
      <Dialog open={deleting !== null} onOpenChange={(show) => { if (!show && !pending) setDeleting(null); }}>
        {deleting && (
          <DialogContent initialFocus={cancelButton} showCloseButton={!pending}>
            <DialogHeader>
              <DialogTitle>Remove payment?</DialogTitle>
              <DialogDescription>{deleting.description} · {displayAmount(deleting.amountMinor)} · {displayDate(deleting.date)}</DialogDescription>
            </DialogHeader>
            {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
            <DialogFooter>
              <Button ref={cancelButton} type="button" variant="outline" onClick={() => setDeleting(null)} disabled={pending}>Cancel</Button>
              <Button type="button" variant="destructive" onClick={remove} disabled={pending}>{pending ? "Removing…" : "Remove payment"}</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
