"use client";

import { ChartNoAxesCombinedIcon } from "lucide-react";
import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { BalancePoint } from "./balance-period";
import { displayAmount, displayAxisAmount, displayAxisDate, displayChange, displayDate } from "@/lib/format";

const dayMs = 86_400_000;

export function BalanceChart({ entries, label, seriesName = "Balance" }: { entries: BalancePoint[]; label: string; seriesName?: string }) {
  const fillId = `balance-fill-${useId()}`;
  if (!entries.length) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/25 px-4 text-center">
        <ChartNoAxesCombinedIcon aria-hidden="true" className="size-5 text-muted-foreground" />
        <p className="text-sm font-medium">No balances logged yet</p>
        <p className="text-xs text-muted-foreground">Save an entry to start your chart.</p>
      </div>
    );
  }

  const points = entries.map(({ date, amountMinor, carriedForward }, index) => ({
    timestamp: Date.parse(date),
    amountMinor,
    carriedForward,
    change: index ? amountMinor - entries[index - 1].amountMinor : null,
  }));
  const first = points[0].timestamp;
  const last = points[points.length - 1].timestamp;
  const tickCount = Math.min(points.length, 5);
  const ticks = tickCount === 1
    ? [first]
    : Array.from({ length: tickCount }, (_, index) =>
      points[Math.round(index * (points.length - 1) / (tickCount - 1))].timestamp,
    );
  const showYear = entries[0].date.slice(0, 4) !== entries[entries.length - 1].date.slice(0, 4);

  return (
    <div role="group" aria-label={label} className="h-64 min-w-0 sm:h-80">
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <AreaChart data={points} margin={{ top: 12, right: 20, bottom: 0, left: 0 }} accessibilityLayer>
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.26} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.03} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
          <XAxis
            dataKey="timestamp"
            type="number"
            domain={first === last ? [first - dayMs, last + dayMs] : [first, last]}
            ticks={ticks}
            tickFormatter={(timestamp) => displayAxisDate(timestamp, showYear)}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickMargin={9}
            minTickGap={18}
            interval="preserveStartEnd"
          />
          <YAxis
            width={53}
            type="number"
            domain={["auto", "auto"]}
            tickFormatter={displayAxisAmount}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickMargin={6}
          />
          <Tooltip
            cursor={{ stroke: "var(--border)", strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as typeof points[number] | undefined;
              if (!active || !point) return null;
              return (
                <div className="min-w-32 rounded-lg border bg-popover px-3 py-2.5 text-xs text-popover-foreground shadow-md">
                  <p className="text-muted-foreground">{displayDate(point.timestamp)}</p>
                  <p className="mt-1 text-sm font-semibold tabular-nums">{displayAmount(point.amountMinor)}</p>
                  {point.carriedForward && <p className="mt-1 text-muted-foreground">Opening balance</p>}
                  {point.change !== null && (
                    <p className={point.change < 0 ? "mt-1 text-destructive" : "mt-1 text-muted-foreground"}>
                      {displayChange(point.change)} from previous point
                    </p>
                  )}
                </div>
              );
            }}
          />
          <Area
            dataKey="amountMinor"
            name={seriesName}
            type="linear"
            stroke="var(--chart-1)"
            strokeWidth={2.25}
            fill={`url(#${fillId})`}
            baseValue="dataMin"
            dot={points.length <= 16 ? { r: 3, fill: "var(--chart-1)", stroke: "var(--card)", strokeWidth: 1 } : false}
            activeDot={{ r: 5, fill: "var(--chart-1)", stroke: "var(--card)", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
