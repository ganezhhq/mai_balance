"use client";

import { CalculatorIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { displayAmount } from "@/lib/format";
import type { RecurringRecord } from "@/lib/recurring";
import { monthlyTotals } from "./monthly-totals";

export function RemainingCalculator({ records, disabled }: {
  records: RecurringRecord[];
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set());
  const [showResult, setShowResult] = useState(false);
  const result = showResult ? monthlyTotals(records, excluded) : null;
  const excludedCount = result ? records.length - result.count : 0;

  function changeOpen(next: boolean) {
    if (next) {
      setExcluded(new Set());
      setShowResult(false);
    }
    setOpen(next);
  }

  function exclude(id: string, checked: boolean) {
    setExcluded((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger render={<Button type="button" variant="outline" disabled={disabled} />}>
        <CalculatorIcon aria-hidden="true" /> Calculate remaining
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-lg">
        <DialogHeader className="pr-7">
          <DialogTitle>{result ? "Monthly calculation" : "Do you want to exclude anything?"}</DialogTitle>
          <DialogDescription>
            {result ? `${result.count} of ${records.length} items included${excludedCount ? ` · ${excludedCount} excluded` : ""}.`
              : "Select any income or payments you want to leave out of this calculation."}
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="min-h-0 space-y-4 overflow-y-auto" aria-live="polite">
            <div className={cn(
              "rounded-xl border px-4 py-4",
              result.remaining < 0 ? "border-destructive/20 bg-destructive/5" : "border-brand/20 bg-brand-soft/55",
            )}>
              <p className="text-sm font-medium">{result.remaining < 0 ? "Monthly shortfall" : "Monthly remaining"}</p>
              <p className={cn(
                "mt-1 text-3xl font-semibold tracking-tight tabular-nums",
                result.remaining < 0 && "text-destructive",
              )}>
                {displayAmount(Math.abs(result.remaining))}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Included income</dt>
                <dd className="mt-1 font-medium tabular-nums">{displayAmount(result.income)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Included payments</dt>
                <dd className="mt-1 font-medium tabular-nums">{displayAmount(result.payments)}</dd>
              </div>
            </dl>
          </div>
        ) : (
          <div className="min-h-0 space-y-3 overflow-y-auto pr-1 scrollbar-thin">
            {(["income", "payment"] as const).map((kind) => {
              const items = records.filter((record) => record.kind === kind);
              if (!items.length) return null;
              return (
                <fieldset key={kind} className="min-w-0 space-y-1.5">
                  <legend className="pb-0.5 text-xs font-medium text-muted-foreground">{kind === "income" ? "Monthly income" : "Monthly payments"}</legend>
                  {items.map((record) => (
                    <label key={record.id} className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 hover:bg-muted/55">
                      <Checkbox
                        aria-label={"Exclude " + record.name}
                        checked={excluded.has(record.id)}
                        onCheckedChange={(checked) => exclude(record.id, checked)}
                      />
                      <span className="min-w-0 flex-1 break-words">{record.name}</span>
                      <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">{displayAmount(record.amountMinor)}</span>
                    </label>
                  ))}
                </fieldset>
              );
            })}
          </div>
        )}

        <DialogFooter>
          {result ? (
            <>
              <Button type="button" variant="outline" onClick={() => setShowResult(false)}>Change exclusions</Button>
              <Button type="button" onClick={() => changeOpen(false)}>Done</Button>
            </>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => changeOpen(false)}>Cancel</Button>
              <Button type="button" onClick={() => setShowResult(true)}>Calculate</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
