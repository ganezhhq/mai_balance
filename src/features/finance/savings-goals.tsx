"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SavingsGoal } from "@/lib/finance";
import { displayDate } from "@/lib/format";
import { displayRupees } from "@/lib/investments";
import { useFinanceSave } from "./use-finance-save";

type Edit = { kind: "create"; id: string } | { kind: "edit" | "remove"; goal: SavingsGoal };

export function SavingsGoalsView({ goals }: { goals: SavingsGoal[] }) {
  const [action, setAction] = useState<Edit | null>(null);
  const { save, clear, busy, error, notice } = useFinanceSave();
  const goal = action?.kind !== "create" ? action?.goal : undefined;

  function open(next: Edit | null) {
    clear();
    setAction(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action) return;
    if (action.kind === "remove") {
      void save("/api/savings-goals", "DELETE", { id: action.goal.id, version: action.goal.version }, "Goal removed.", () => setAction(null));
      return;
    }
    const form = new FormData(event.currentTarget);
    void save("/api/savings-goals", "POST", {
      id: action.kind === "create" ? action.id : action.goal.id, version: goal?.version,
      name: form.get("name"), target: form.get("target"), saved: form.get("saved"), targetDate: form.get("targetDate") || null,
    }, "Goal saved.", () => setAction(null));
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Savings Goals</h1>
        <Button disabled={busy} onClick={() => open({ kind: "create", id: crypto.randomUUID() })}><PlusIcon /> Add goal</Button>
      </div>
      <p role="status" className={notice ? "text-sm text-muted-foreground" : "sr-only"}>{notice}</p>
      {!goals.length && <Card><CardContent className="text-sm text-muted-foreground">Add a goal to track what you’ve saved and how much is left.</CardContent></Card>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {goals.map((item) => {
          const progress = Math.min(100, item.savedMinor / item.targetMinor * 100);
          return (
            <Card key={item.id}>
              <CardHeader className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <CardTitle className="break-words">{item.name}</CardTitle>
                  {item.targetDate && <p className="mt-1 text-xs text-muted-foreground">Target {displayDate(item.targetDate)}</p>}
                </div>
                <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Edit ${item.name}`} disabled={busy} onClick={() => open({ kind: "edit", goal: item })}><PencilIcon /></Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${item.name}`} disabled={busy} onClick={() => open({ kind: "remove", goal: item })}><Trash2Icon /></Button>
                </div>
              </CardHeader>
              <CardContent className="grid gap-2">
                <p className="text-lg font-semibold tabular-nums">{displayRupees(item.savedMinor)} <span className="text-xs font-normal text-muted-foreground">of {displayRupees(item.targetMinor)}</span></p>
                <progress className="h-2 w-full accent-primary" aria-label={`Progress for ${item.name}`} value={progress} max={100} />
                <p className="text-xs text-muted-foreground">{progress === 100 ? "Goal reached" : `${displayRupees(item.targetMinor - item.savedMinor)} left to save`}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <Dialog open={action !== null} onOpenChange={(show) => { if (!show && !busy) open(null); }}>
        {action && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{action.kind === "create" ? "Add savings goal" : action.kind === "edit" ? "Update savings goal" : "Remove savings goal?"}</DialogTitle>
              <DialogDescription>{action.kind === "remove" ? goal?.name : "Enter the total you’ve set aside so far."}</DialogDescription>
            </DialogHeader>
            <form className="grid gap-3" method="post" onSubmit={submit}>
              {action.kind !== "remove" && (
                <>
                  <div className="grid gap-1"><Label htmlFor="goal-name">Goal name</Label><Input id="goal-name" name="name" required maxLength={100} defaultValue={goal?.name} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-1"><Label htmlFor="goal-target">Target amount (₹)</Label><Input id="goal-target" name="target" inputMode="decimal" maxLength={15} required defaultValue={goal && (goal.targetMinor / 100).toFixed(2)} /></div>
                    <div className="grid gap-1"><Label htmlFor="goal-saved">Saved so far (₹)</Label><Input id="goal-saved" name="saved" inputMode="decimal" maxLength={15} required defaultValue={((goal?.savedMinor ?? 0) / 100).toFixed(2)} /></div>
                  </div>
                  <div className="grid gap-1"><Label htmlFor="goal-date">Target date (optional)</Label><Input id="goal-date" name="targetDate" type="date" defaultValue={goal?.targetDate ?? ""} /></div>
                </>
              )}
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={busy} onClick={() => open(null)}>Cancel</Button>
                <Button type="submit" variant={action.kind === "remove" ? "destructive" : "default"} disabled={busy}>{action.kind === "remove" ? "Remove goal" : "Save goal"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
