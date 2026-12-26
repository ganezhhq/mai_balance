"use client";

import { CalendarDaysIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { BalanceEntry, BankAccount } from "@/lib/balance";
import { BalanceChart } from "./balance-chart";
import { BalanceHistory } from "./balance-history";
import { BalanceMetrics } from "./balance-metrics";
import { balancePeriod, balanceRanges, type BalanceRange } from "./balance-period";
import { displayDateRange } from "@/lib/format";

export function BalanceView({ account, entries }: {
  account?: BankAccount;
  entries: BalanceEntry[];
}) {
  const [range, setRange] = useState<BalanceRange>("all");
  const period = balancePeriod(entries, range);
  const chartTitle = account ? "Balance over time" : "Total balance over time";

  return (
    <div className="grid gap-4">
      {period.start && period.latest && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
              <CalendarDaysIcon aria-hidden="true" className="size-4 shrink-0" />
              {displayDateRange(period.start, period.latest.date)}
            </p>
            <div role="group" aria-label="Balance period" className="flex flex-wrap items-center gap-0.5 rounded-lg border bg-muted/75 p-0.5">
              {balanceRanges.map(({ id, label }) => (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-pressed={range === id}
                  className={cn(
                    "border-transparent px-2.5 text-muted-foreground hover:text-foreground sm:px-3",
                    range === id && "border-border bg-card text-foreground shadow-xs hover:bg-card",
                  )}
                  onClick={() => setRange(id)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
          <BalanceMetrics period={period} combined={!account} />
        </>
      )}

      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>{chartTitle}</CardTitle>
          {!account && <CardDescription>Combines active accounts in the same currency.</CardDescription>}
          {account?.archived && (
            <CardDescription>Archived. Restore this account to log or edit balances.</CardDescription>
          )}
        </CardHeader>
        <CardContent>
          <BalanceChart entries={period.points} label={chartTitle} />
        </CardContent>
      </Card>

      <BalanceHistory
        key={(account?.id ?? "total") + ":" + (account?.archived ?? false) + ":" + range}
        account={account}
        entries={period.history}
      />
    </div>
  );
}
