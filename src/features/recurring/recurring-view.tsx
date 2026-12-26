"use client";

import { useWorkspaceFetch } from "@/features/workspaces/workspace-context";

import { ArrowDownLeftIcon, ArrowUpRightIcon, PencilIcon, PlusIcon, RepeatIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { displayAmount } from "@/lib/format";
import type { RecurringRecord } from "@/lib/recurring";
import { monthlyTotals } from "./monthly-totals";
import { RemainingCalculator } from "./remaining-calculator";

type Action = { kind: "add"; id: string } | { kind: "edit" | "delete"; record: RecurringRecord };

const directions = [
  { value: "payment", label: "Outgoing payment" },
  { value: "income", label: "Incoming money" },
] as const;

export function RecurringView({ records }: { records: RecurringRecord[] }) {
  const workspaceFetch = useWorkspaceFetch();
  const router = useRouter();
  const cancelButton = useRef<HTMLButtonElement>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [direction, setDirection] = useState<RecurringRecord["kind"]>("payment");
  const [saving, setSaving] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busy = saving || refreshing;
  const current = action && action.kind !== "add" ? action.record : null;
  const { income, payments } = monthlyTotals(records);

  function open(next: Action) {
    setDirection(next.kind === "add" ? "payment" : next.record.kind);
    setError("");
    setNotice("");
    setAction(next);
  }

  function close() {
    setError("");
    setAction(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || busy) return;
    const fields = new FormData(event.currentTarget);
    const day = fields.get("day");
    const method = action.kind === "add" ? "POST" : action.kind === "edit" ? "PATCH" : "DELETE";
    const data = {
      id: action.kind === "add" ? action.id : action.record.id,
      ...(current && { version: current.version }),
      ...(method !== "DELETE" && {
        name: fields.get("name"),
        kind: direction,
        amount: fields.get("amount"),
        dayOfMonth: day ? Number(day) : null,
      }),
    };

    setSaving(true);
    setError("");
    try {
      const response = await workspaceFetch("/api/recurring", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? "Couldn’t update your recurring items. Try again.");
        if (response.status === 401 || response.status === 409) refresh(() => router.refresh());
        return;
      }

      setNotice(method === "DELETE" ? "Recurring item deleted." : "Recurring item saved.");
      close();
      refresh(() => router.refresh());
    } catch {
      setError("Couldn’t update your recurring items. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Recurring payments</h1>
          <p className="text-sm text-muted-foreground">Keep a record of money coming in and going out each month.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {records.length > 0 && <RemainingCalculator records={records} disabled={busy} />}
          <Button type="button" onClick={() => open({ kind: "add", id: crypto.randomUUID() })} disabled={busy}>
            <PlusIcon aria-hidden="true" /> Add recurring item
          </Button>
        </div>
      </div>

      {records.length > 0 && (
        <section aria-label="Monthly totals" className="grid gap-3 sm:grid-cols-2">
          <Card className="gap-3 bg-[linear-gradient(125deg,var(--brand-soft),var(--card)_82%)] ring-brand/20">
            <CardHeader className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm">Monthly income</CardTitle>
              <ArrowDownLeftIcon aria-hidden="true" className="size-4 text-brand" />
            </CardHeader>
            <CardContent><p className="text-2xl font-semibold tracking-tight tabular-nums">{displayAmount(income)}</p></CardContent>
          </Card>
          <Card className="gap-3">
            <CardHeader className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm">Monthly payments</CardTitle>
              <ArrowUpRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent><p className="text-2xl font-semibold tracking-tight tabular-nums">{displayAmount(payments)}</p></CardContent>
          </Card>
        </section>
      )}

      <Card>
        {records.length > 0 && <CardHeader><CardTitle>Monthly records</CardTitle></CardHeader>}
        <CardContent>
          {records.length ? (
            <ul aria-label="Monthly records" className="divide-y divide-border">
              {records.map((record) => {
                const Icon = record.kind === "income" ? ArrowDownLeftIcon : ArrowUpRightIcon;
                return (
                  <li key={record.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5 first:pt-1 last:pb-1">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-brand">
                      <Icon aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-28 flex-1">
                      <p className="break-words font-medium">{record.name}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        <span>{record.kind === "income" ? "Income" : "Payment"}</span>
                        {record.dayOfMonth !== null && <span>Day {record.dayOfMonth} each month</span>}
                      </p>
                    </div>
                    <p className="ml-auto text-right font-semibold tabular-nums">
                      {displayAmount(record.amountMinor)} <span className="font-normal text-muted-foreground">/ mo</span>
                    </p>
                    <div className="shrink-0">
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={"Edit " + record.name} aria-haspopup="dialog" title="Edit recurring item" disabled={busy} onClick={() => open({ kind: "edit", record })}>
                        <PencilIcon aria-hidden="true" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={"Delete " + record.name} aria-haspopup="dialog" title="Delete recurring item" className="text-muted-foreground hover:text-destructive" disabled={busy} onClick={() => open({ kind: "delete", record })}>
                        <Trash2Icon aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="grid justify-items-center gap-2 px-4 py-8 text-center">
              <RepeatIcon aria-hidden="true" className="size-5 text-brand" />
              <p className="font-medium">No recurring items yet</p>
              <CardDescription>Add an item like salary, rent, or a subscription.</CardDescription>
            </div>
          )}
        </CardContent>
      </Card>

      <p role="status" className="sr-only">{notice}</p>
      <Dialog open={action !== null} onOpenChange={(show) => { if (!show && !saving) close(); }}>
        {action && (
          <DialogContent initialFocus={action.kind === "delete" ? cancelButton : undefined} showCloseButton={!saving}>
            <DialogHeader>
              <DialogTitle>{action.kind === "add" ? "Add recurring item" : action.kind === "edit" ? "Edit recurring item" : "Delete recurring item?"}</DialogTitle>
              {action.kind === "delete" && <DialogDescription>Remove {action.record.name} from your monthly records.</DialogDescription>}
            </DialogHeader>
            <form method="post" onSubmit={submit} className="grid gap-4">
              {action.kind !== "delete" && (
                <>
                  <div className="grid gap-1.5">
                    <Label htmlFor="recurring-name">Name</Label>
                    <Input id="recurring-name" name="name" placeholder="e.g. Salary or rent" defaultValue={current?.name ?? ""} maxLength={100} required disabled={saving} className="h-9" />
                  </div>
                  <div className="grid gap-1.5">
                    <Label id="recurring-type-label" htmlFor="recurring-type">Type</Label>
                    <Select items={directions} value={direction} onValueChange={(value) => { if (value) setDirection(value); }} disabled={saving}>
                      <SelectTrigger id="recurring-type" aria-labelledby="recurring-type-label" className="h-9 w-full"><SelectValue /></SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        {directions.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid min-w-0 gap-1.5">
                      <Label htmlFor="recurring-amount">Monthly amount</Label>
                      <Input id="recurring-amount" name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" placeholder="0.00" defaultValue={current ? (current.amountMinor / 100).toFixed(2) : ""} required disabled={saving} className="h-9 tabular-nums" />
                    </div>
                    <div className="grid min-w-0 gap-1.5">
                      <Label htmlFor="recurring-day" className="flex-wrap gap-x-1 gap-y-0.5">Day of month <span className="font-normal text-muted-foreground">(optional)</span></Label>
                      <Input id="recurring-day" name="day" type="number" inputMode="numeric" min="1" max="31" step="1" placeholder="1–31" defaultValue={current?.dayOfMonth ?? ""} disabled={saving} className="h-9" />
                    </div>
                  </div>
                </>
              )}
              {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
              <DialogFooter>
                <Button ref={cancelButton} type="button" variant="outline" onClick={close} disabled={saving}>Cancel</Button>
                <Button type="submit" variant={action.kind === "delete" ? "destructive" : "default"} disabled={saving}>
                  {saving ? "Saving…" : action.kind === "delete" ? "Delete item" : "Save item"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
