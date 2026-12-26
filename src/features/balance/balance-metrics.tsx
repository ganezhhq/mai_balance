import { ArrowDownRightIcon, ArrowUpRightIcon, ChartNoAxesCombinedIcon, WalletIcon } from "lucide-react";
import { cn } from "cn";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { balancePeriod } from "./balance-period";
import { displayAmount, displayChange, displayDate } from "@/lib/format";

const percent = new Intl.NumberFormat("en", {
  style: "percent",
  signDisplay: "exceptZero",
  maximumFractionDigits: 1,
});

export function BalanceMetrics({ period, combined }: {
  period: ReturnType<typeof balancePeriod>;
  combined: boolean;
}) {
  const { latest, firstPoint, change, high, low } = period;
  if (!latest || !firstPoint || !high || !low) return null;

  const MovementIcon = change === null || change === 0 ? ChartNoAxesCombinedIcon
    : change > 0 ? ArrowUpRightIcon : ArrowDownRightIcon;
  const relativeChange = change !== null && firstPoint.amountMinor > 0
    ? percent.format(change / firstPoint.amountMinor)
    : null;

  return (
    <section aria-label="Balance summary" className="grid gap-3 md:grid-cols-3">
      <Card className="gap-3 bg-[linear-gradient(125deg,var(--brand-soft),var(--card)_80%)] ring-brand/20">
        <CardHeader className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm">{combined ? "Total balance" : "Latest balance"}</CardTitle>
          <WalletIcon aria-hidden="true" className="size-4 shrink-0 text-brand" />
        </CardHeader>
        <CardContent>
          <p className="break-all text-2xl leading-tight font-semibold tracking-tight tabular-nums lg:text-[1.75rem]">{displayAmount(latest.amountMinor)}</p>
          <p className="mt-1.5 text-xs text-muted-foreground">As of {displayDate(latest.date)}</p>
        </CardContent>
      </Card>
      <Card className="gap-3">
        <CardHeader className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm">Period change</CardTitle>
          <MovementIcon aria-hidden="true" className={cn("size-4 shrink-0", change !== null && change < 0 ? "text-destructive" : "text-brand")} />
        </CardHeader>
        <CardContent>
          <p className={cn("break-all text-2xl leading-tight font-semibold tracking-tight tabular-nums lg:text-[1.75rem]", change !== null && change < 0 && "text-destructive")}>
            {change === null ? "—" : displayChange(change)}
          </p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {change === null ? "Log another balance to compare" : relativeChange ? `${relativeChange} from opening balance` : "Compared with the opening balance"}
          </p>
        </CardContent>
      </Card>
      <Card className="gap-3">
        <CardHeader>
          <CardTitle className="text-sm">Period range</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 divide-x divide-border">
            <div className="min-w-0 pr-2.5">
              <dt className="text-xs text-muted-foreground">Low</dt>
              <dd className="mt-1 break-all text-base font-semibold tracking-tight tabular-nums lg:text-lg">{displayAmount(low.amountMinor)}</dd>
            </div>
            <div className="min-w-0 pl-2.5">
              <dt className="text-xs text-muted-foreground">High</dt>
              <dd className="mt-1 break-all text-base font-semibold tracking-tight tabular-nums lg:text-lg">{displayAmount(high.amountMinor)}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>
    </section>
  );
}
