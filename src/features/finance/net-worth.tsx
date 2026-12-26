"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BalanceChart } from "@/features/balance/balance-chart";
import { amountInput } from "@/lib/amount";
import { netValue, type NetWorthSnapshot } from "@/lib/finance";
import { displayDate } from "@/lib/format";
import { displayRupees } from "@/lib/investments";
import { useFinanceSave } from "./use-finance-save";

type Assets = Omit<NetWorthSnapshot, "liabilitiesMinor"> & { unpriced: number; cachedQuotes: boolean };

export function NetWorthView({ assets, snapshots }: { assets: Assets; snapshots: NetWorthSnapshot[] }) {
  const { save, busy, error, notice } = useFinanceSave();
  const latest = snapshots.at(-1);
  const [liabilities, setLiabilities] = useState(((latest?.liabilitiesMinor ?? 0) / 100).toFixed(2));
  const parsed = amountInput.safeParse(liabilities);
  const valid = parsed.success && parsed.data >= 0;
  const netWorth = valid ? netValue({ ...assets, liabilitiesMinor: parsed.data }) : null;
  const todaySaved = latest?.date === assets.date;

  function record(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || assets.unpriced) return;
    void save("/api/net-worth", "POST", { liabilities }, "Net worth snapshot saved.");
  }

  return (
    <div className="grid gap-4">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Net Worth</h1>
        <p className="text-sm text-muted-foreground">Bank balances plus investments, minus liabilities.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { title: "Net worth", value: assets.unpriced || netWorth === null ? "Unavailable" : displayRupees(netWorth) },
          { title: "Bank balances", value: displayRupees(assets.bankMinor) },
          { title: assets.unpriced ? "Priced investments" : "Investments", value: displayRupees(assets.investmentMinor) },
        ].map(({ title, value }) => (
          <Card key={title} className="gap-2">
            <CardHeader><CardTitle className="text-sm">{title}</CardTitle></CardHeader>
            <CardContent><p className="break-words text-xl font-semibold tabular-nums">{value}</p></CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader><CardTitle>Snapshot for {displayDate(assets.date)}</CardTitle></CardHeader>
        <CardContent className="grid gap-3">
          <form method="post" onSubmit={record} className="flex flex-wrap items-end gap-3">
            <div className="grid gap-1">
              <Label htmlFor="net-worth-liabilities">Total liabilities (₹)</Label>
              <Input id="net-worth-liabilities" value={liabilities} onChange={(event) => setLiabilities(event.currentTarget.value)} inputMode="decimal" maxLength={15} required />
            </div>
            <Button type="submit" disabled={busy || !valid || assets.unpriced > 0}>{todaySaved ? "Update today’s snapshot" : "Save today’s snapshot"}</Button>
          </form>
          {assets.unpriced > 0 && <p className="text-sm text-muted-foreground">A snapshot needs a value for every investment. {assets.unpriced} {assets.unpriced === 1 ? "holding is" : "holdings are"} missing a valuation.</p>}
          {assets.cachedQuotes && <p className="text-xs text-muted-foreground">Metal holdings use the last available IBJA rates.</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Net worth history</CardTitle></CardHeader>
        <CardContent>
          {snapshots.length > 0
            ? <BalanceChart label="Net worth history chart" seriesName="Net worth" entries={snapshots.map((snapshot) => ({ date: snapshot.date, amountMinor: netValue(snapshot), carriedForward: false }))} />
            : <p className="text-sm text-muted-foreground">Save your first snapshot to start the chart.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
