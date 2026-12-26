import type { RecurringRecord } from "@/lib/recurring";

export function monthlyTotals(records: RecurringRecord[], excluded?: ReadonlySet<string>) {
  let income = 0;
  let payments = 0;
  let count = 0;

  for (const record of records) {
    if (excluded?.has(record.id)) continue;
    count += 1;
    if (record.kind === "income") income += record.amountMinor;
    else payments += record.amountMinor;
  }

  return { income, payments, remaining: income - payments, count };
}
