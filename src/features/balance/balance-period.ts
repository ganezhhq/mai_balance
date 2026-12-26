import type { BalanceEntry } from "@/lib/balance";

export const balanceRanges = [
  { id: "30d", label: "30 days", days: 30 },
  { id: "90d", label: "90 days", days: 90 },
  { id: "1y", label: "1 year", days: 365 },
  { id: "all", label: "All time", days: null },
] as const;

export type BalanceRange = typeof balanceRanges[number]["id"];
export type BalancePoint = BalanceEntry & { carriedForward?: boolean };
export type BalanceHistoryEntry = BalanceEntry & { change: number | null };

const dayMs = 86_400_000;

export function balancePeriod(entries: BalanceEntry[], range: BalanceRange) {
  const first = entries[0];
  const latest = entries.at(-1);
  const days = balanceRanges.find(({ id }) => id === range)?.days;
  const start = first && latest && days
    ? new Date(Math.max(Date.parse(first.date), Date.parse(latest.date) - (days - 1) * dayMs)).toISOString().slice(0, 10)
    : first?.date;
  const firstIndex = start ? entries.findIndex(({ date }) => date >= start) : 0;
  const visible = entries.slice(firstIndex);
  const opening = firstIndex > 0 && start && visible[0].date > start
    ? { date: start, amountMinor: entries[firstIndex - 1].amountMinor, carriedForward: true }
    : null;
  const points: BalancePoint[] = opening ? [opening, ...visible] : visible;
  const firstPoint = points[0];
  const change = latest && firstPoint && points.length > 1 ? latest.amountMinor - firstPoint.amountMinor : null;
  const history = visible.map((entry, index) => {
    const previous = entries[firstIndex + index - 1];
    return { ...entry, change: previous ? entry.amountMinor - previous.amountMinor : null };
  }).reverse();

  let high = firstPoint;
  let low = firstPoint;
  for (const point of points) {
    if (point.amountMinor > high.amountMinor) high = point;
    if (point.amountMinor < low.amountMinor) low = point;
  }

  return { points, history, latest, start, firstPoint, change, high, low };
}

export function balanceCsv(history: BalanceHistoryEntry[]) {
  const lines = history.map(({ date, amountMinor, change }) =>
    [date, (amountMinor / 100).toFixed(2), change === null ? "" : (change / 100).toFixed(2)].join(","),
  );
  return ["Date,Balance,Change from previous entry", ...lines].join("\r\n") + "\r\n";
}
