"use client";

import { useWorkspaceFetch } from "@/features/workspaces/workspace-context";

import { CalendarDaysIcon, CheckIcon, EllipsisIcon, ListTodoIcon, PencilIcon, PlusIcon, RotateCcwIcon, Trash2Icon, WalletIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { displayAmount, displayDate } from "@/lib/format";
import type { SpendingPlan } from "@/lib/plans";

const filters = [
  { value: "all", label: "All plans" },
  { value: "planned", label: "Planned" },
  { value: "completed", label: "Completed" },
] as const;

type Filter = typeof filters[number]["value"];
type Action = { kind: "add"; id: string } | { kind: "edit" | "delete"; plan: SpendingPlan };

export function PlansView({ plans }: { plans: SpendingPlan[] }) {
  const workspaceFetch = useWorkspaceFetch();
  const router = useRouter();
  const cancelButton = useRef<HTMLButtonElement>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [action, setAction] = useState<Action | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busy = saving || refreshing;

  const planned = plans.filter(({ status }) => status === "planned").sort((a, b) =>
    (a.targetDate ?? "9999-99-99").localeCompare(b.targetDate ?? "9999-99-99") || b.createdAt.localeCompare(a.createdAt),
  );
  const completed = plans.filter(({ status }) => status === "completed").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const visible = filter === "all" ? [...planned, ...completed] : filter === "planned" ? planned : completed;
  const total = planned.reduce((sum, plan) => sum + plan.estimateMinor, 0);
  const next = planned.find(({ targetDate }) => targetDate);
  const current = action?.kind === "edit" || action?.kind === "delete" ? action.plan : null;

  function open(nextAction: Action) {
    setAction(nextAction);
    setError("");
    setNotice("");
  }

  function close() {
    setAction(null);
    setError("");
  }

  async function mutate(method: "POST" | "PATCH" | "DELETE", data: object, message: string) {
    if (busy) return;
    setSaving(true);
    setError("");
    setNotice("");

    try {
      const response = await workspaceFetch("/api/plans", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setError(result?.error ?? "Couldn’t update your plans. Try again.");
        if ([401, 404, 409].includes(response.status)) refresh(() => router.refresh());
        return;
      }

      if (method === "POST" && filter === "completed") setFilter("all");
      close();
      setNotice(message);
      refresh(() => router.refresh());
    } catch {
      setError("Couldn’t update your plans. Try again.");
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action) return;
    if (action.kind === "delete") {
      void mutate("DELETE", { id: action.plan.id, version: action.plan.version }, "Plan deleted.");
      return;
    }
    const fields = new FormData(event.currentTarget);
    const details = {
      title: fields.get("title"),
      estimate: fields.get("estimate"),
      targetDate: fields.get("targetDate") || null,
    };
    if (action.kind === "add") {
      void mutate("POST", { ...details, id: action.id }, "Plan added.");
    } else {
      void mutate("PATCH", { ...details, action: "edit", id: action.plan.id, version: action.plan.version }, "Plan updated.");
    }
  }

  function toggleStatus(plan: SpendingPlan) {
    const status = plan.status === "planned" ? "completed" : "planned";
    void mutate("PATCH", { action: "status", id: plan.id, version: plan.version, status }, status === "completed" ? "Plan completed." : "Plan reopened.");
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Spending plans</h1>
          <p className="text-sm text-muted-foreground">Keep track of future purchases and estimated costs.</p>
        </div>
        <Button type="button" onClick={() => open({ kind: "add", id: crypto.randomUUID() })} disabled={busy}>
          <PlusIcon aria-hidden="true" /> Add plan
        </Button>
      </div>

      {plans.length > 0 && (
        <section aria-label="Plan summary" className="grid gap-3 sm:grid-cols-2">
          <Card className="gap-3 bg-[linear-gradient(125deg,var(--brand-soft),var(--card)_82%)] ring-brand/20">
            <CardHeader className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm">Planned total</CardTitle>
              <WalletIcon className="size-4 text-brand" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold tracking-tight tabular-nums">{displayAmount(total)}</p>
              <p className="mt-1 text-xs text-muted-foreground">{planned.length} {planned.length === 1 ? "open plan" : "open plans"}</p>
            </CardContent>
          </Card>
          <Card className="gap-3">
            <CardHeader className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm">Earliest target</CardTitle>
              <CalendarDaysIcon className="size-4 text-brand" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              {next?.targetDate ? (
                <>
                  <p className="text-2xl font-semibold tracking-tight"><time dateTime={next.targetDate}>{displayDate(next.targetDate)}</time></p>
                  <p className="mt-1 truncate text-xs text-muted-foreground">{next.title}</p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No target dates set.</p>
              )}
            </CardContent>
          </Card>
        </section>
      )}

      <Card>
        {plans.length > 0 && (
          <CardHeader>
            <div role="group" aria-label="Filter plans" className="flex flex-wrap gap-1">
              {filters.map(({ value, label }) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={value === filter ? "secondary" : "ghost"}
                  aria-pressed={value === filter}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </CardHeader>
        )}
        <CardContent>
          {visible.length ? (
            <ul aria-label="Spending plans" className="divide-y divide-border">
              {visible.map((plan) => (
                <li key={plan.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5 first:pt-1 last:pb-1">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                    {plan.status === "completed" ? <CheckIcon aria-hidden="true" className="size-4 text-brand" /> : <ListTodoIcon aria-hidden="true" className="size-4" />}
                  </span>
                  <div className="min-w-28 flex-1">
                    <p className="break-words font-medium">{plan.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      <span>{plan.status === "completed" ? "Completed" : "Planned"}</span>
                      {plan.targetDate && <time dateTime={plan.targetDate}>{displayDate(plan.targetDate)}</time>}
                    </p>
                  </div>
                  <p className="ml-auto text-right font-semibold tabular-nums">
                    <span className="sr-only">Estimated cost </span>{displayAmount(plan.estimateMinor)}
                  </p>
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={"Actions for " + plan.title} disabled={busy} />}>
                      <EllipsisIcon aria-hidden="true" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      <DropdownMenuItem onClick={() => open({ kind: "edit", plan })}><PencilIcon /> Edit plan</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => toggleStatus(plan)}>
                        {plan.status === "planned" ? <><CheckIcon /> Mark complete</> : <><RotateCcwIcon /> Reopen plan</>}
                      </DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onClick={() => open({ kind: "delete", plan })}><Trash2Icon /> Delete plan</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid justify-items-center gap-2 px-4 py-8 text-center">
              <ListTodoIcon aria-hidden="true" className="size-5 text-brand" />
              <p className="font-medium">
                {filter === "completed" ? "No completed plans" : filter === "planned" ? "No open plans" : "No plans yet"}
              </p>
              {plans.length === 0 && <p className="text-xs text-muted-foreground">Add a purchase or expense you’re planning and enter its estimated cost.</p>}
            </div>
          )}
        </CardContent>
      </Card>

      {!action && error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p role="status" className="sr-only">{notice}</p>
      <Dialog open={action !== null} onOpenChange={(show) => { if (!show && !saving) close(); }}>
        {action && (
          <DialogContent initialFocus={action.kind === "delete" ? cancelButton : undefined} showCloseButton={!saving}>
            <DialogHeader>
              <DialogTitle>{action.kind === "add" ? "Add plan" : action.kind === "edit" ? "Edit plan" : "Delete plan?"}</DialogTitle>
              {action.kind === "delete" && <DialogDescription>Remove {action.plan.title} from your spending plans.</DialogDescription>}
            </DialogHeader>
            <form method="post" onSubmit={submit} className="grid gap-4">
              {action.kind !== "delete" && (
                <>
                  <div className="grid gap-1.5">
                    <Label htmlFor="plan-title">Plan name</Label>
                    <Input id="plan-title" name="title" placeholder="e.g. Hair transplant or new watch" defaultValue={current?.title ?? ""} maxLength={100} required disabled={saving} className="h-9" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid min-w-0 gap-1.5">
                      <Label htmlFor="plan-estimate">Estimated cost</Label>
                      <Input id="plan-estimate" name="estimate" type="number" inputMode="decimal" step="0.01" min="0" placeholder="0.00" defaultValue={current ? (current.estimateMinor / 100).toFixed(2) : ""} required disabled={saving} className="h-9 tabular-nums" />
                    </div>
                    <div className="grid min-w-0 gap-1.5">
                      <Label htmlFor="plan-target">Target date <span className="font-normal text-muted-foreground">(optional)</span></Label>
                      <Input id="plan-target" name="targetDate" type="date" defaultValue={current?.targetDate ?? ""} disabled={saving} className="h-9" />
                    </div>
                  </div>
                </>
              )}
              {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
              <DialogFooter>
                <Button ref={cancelButton} type="button" variant="outline" onClick={close} disabled={saving}>Cancel</Button>
                <Button type="submit" variant={action.kind === "delete" ? "destructive" : "default"} disabled={saving}>
                  {saving ? "Saving…" : action.kind === "delete" ? "Delete plan" : action.kind === "edit" ? "Save changes" : "Save plan"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
