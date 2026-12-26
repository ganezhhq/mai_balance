import type { BalanceEntry } from "./balance";

export function combinedTimeline(accountTimelines: BalanceEntry[][]): BalanceEntry[] {
  const changes = new Map<string, number>();
  for (const timeline of accountTimelines) {
    let previous = 0;
    for (const point of timeline) {
      const change = point.amountMinor - previous;
      changes.set(point.date, (changes.get(point.date) ?? 0) + change);
      previous = point.amountMinor;
    }
  }

  let total = 0;
  return [...changes.keys()].sort().map((date) => {
    total += changes.get(date) ?? 0;
    return { date, amountMinor: total };
  });
}
